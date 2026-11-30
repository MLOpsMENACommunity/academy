import { READ_TIMEOUT_MS, timeoutFor } from './container-fetch.ts';
import { REVALIDATE_HEADER } from './revalidate.ts';

/**
 * Origin mode: the Worker forwards to the VPS (deploy/vps/) instead of the Cloudflare Containers.
 *
 *   ACADEMY_BACKEND = "containers"  (default) web and API run in Cloudflare Containers (index.ts)
 *   ACADEMY_BACKEND = "origin"      every request that would have gone to a container is fetched
 *                                   from ORIGIN_URL (https://academy-origin.mlopsmena.com), same
 *                                   method, path, query and body
 *
 * Everything else stays in the Worker either way: redirects to the canonical host, early answers
 * (early-answers.ts), the edge cache (edge-cache.ts), robots (robots.ts) and the revalidation
 * endpoint (revalidate.ts), which in origin mode revalidates the VPS web app and purges the edge.
 *
 * Each forwarded request carries two headers that nginx on the VPS expects
 * (deploy/vps/nginx/conf.d/academy-hardening.conf and academy-origin-auth.conf):
 *
 *   X-Origin-Auth: <ORIGIN_SHARED_SECRET>        academy-origin answers 403 without it
 *   X-Academy-Client-IP: <visitor's CF-Connecting-IP>   trusted by nginx only with the secret,
 *                                                then sent to the app as the single X-Forwarded-For
 *
 * Copies of either header sent by the visitor are dropped first. nginx strips both before the
 * app (snippets/academy-proxy.conf), and the secret never appears in a response or a log line.
 *
 * Nothing here needs a Container, a Durable Object or an email binding, so origin mode runs on
 * the free Workers plan. The cron that wakes the API container for jobs is a no-op in origin
 * mode: the API on the VPS runs its own schedule (JOBS_ENABLED=true).
 *
 * Pure functions (plus a fetch wrapper), tested under Node like the other modules.
 */
export type Backend = 'containers' | 'origin';

export const ORIGIN_AUTH_HEADER = 'x-origin-auth';
export const CLIENT_IP_HEADER = 'x-academy-client-ip';
/** The VPS web app's revalidation endpoint (nginx lets it through only with the secret). */
export const ORIGIN_REVALIDATE_PATH = '/api/internal/revalidate';
export const ORIGIN_RETRY_AFTER_S = 30;

export interface OriginEnv {
  ACADEMY_BACKEND?: string;
  ORIGIN_URL?: string;
  ORIGIN_SHARED_SECRET?: string;
  ACADEMY_HOSTNAME: string;
}

/** "origin" only when ACADEMY_BACKEND says exactly that; anything else keeps the containers. */
export function backendMode(env: { ACADEMY_BACKEND?: string }): Backend {
  return env.ACADEMY_BACKEND?.trim().toLowerCase() === 'origin' ? 'origin' : 'containers';
}

/** Same rule as nginx/install.sh for the secret: 32-128 letters and digits. */
const SECRET = /^[A-Za-z0-9]{32,128}$/;

/**
 * Why origin mode can't forward, or null when it can. Never includes the secret itself.
 * ORIGIN_URL must be an https URL on another host than the site (or the Worker would call itself).
 */
export function originProblem(env: OriginEnv): string | null {
  let url: URL;
  try {
    url = new URL(env.ORIGIN_URL ?? '');
  } catch {
    return 'ORIGIN_URL is not set or not a URL';
  }
  if (url.protocol !== 'https:') return 'ORIGIN_URL must be https';
  if (url.hostname === env.ACADEMY_HOSTNAME) return 'ORIGIN_URL must not be the site hostname (the Worker would call itself)';
  if (!SECRET.test(env.ORIGIN_SHARED_SECRET ?? '')) return 'ORIGIN_SHARED_SECRET is not set (32-128 letters and digits)';
  return null;
}

/**
 * `cache: "no-store"` on the subrequest: Cloudflare's cache is skipped (supported by the Workers
 * runtime at our compatibility date; the default workers-types entrypoint doesn't declare it yet).
 */
const NO_STORE = { cache: 'no-store' } as RequestInit;

/** Headers never passed on from the visitor: ours to set, or the proxy's. */
const DROPPED = [ORIGIN_AUTH_HEADER, CLIENT_IP_HEADER, 'host', 'x-forwarded-for', 'x-real-ip', 'forwarded', 'x-forwarded-proto', 'x-forwarded-host'];

/**
 * The request to the origin: the visitor's method, path, query, body and headers, minus any
 * X-Origin-Auth / X-Academy-Client-IP they sent, plus ours. Host is the origin's (never the
 * site's: that would route the subrequest back to this Worker). Redirects go back to the
 * browser as they are, and Cloudflare's own cache is skipped for the subrequest (the Worker's
 * edge cache decides what is stored, and an origin copy must never answer without the secret).
 * Call only after originProblem(env) returned null.
 */
export function originRequest(request: Request, env: OriginEnv): Request {
  const incoming = new URL(request.url);
  const target = new URL(env.ORIGIN_URL!);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  for (const h of DROPPED) headers.delete(h);
  headers.set(ORIGIN_AUTH_HEADER, env.ORIGIN_SHARED_SECRET!);
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) headers.set(CLIENT_IP_HEADER, ip);
  headers.set('x-forwarded-proto', 'https');
  headers.set('x-forwarded-host', incoming.host);
  return new Request(new Request(target.toString(), request), { headers, redirect: 'manual', ...NO_STORE });
}

/**
 * What the visitor gets when the origin can't answer: a 503 with Retry-After, in English and
 * Arabic, never cached. JSON for /api (the web app's client reads `message`), a page otherwise.
 */
export function originUnavailable(request: Request): Response {
  const headers = { 'retry-after': String(ORIGIN_RETRY_AFTER_S), 'cache-control': 'no-store', 'x-academy-origin': 'unavailable' };
  const path = new URL(request.url).pathname;
  const head = request.method === 'HEAD';
  if (path === '/api' || path.startsWith('/api/')) {
    return Response.json(
      {
        statusCode: 503,
        message: 'The academy is temporarily unavailable. Please try again in a minute.',
        messageAr: 'الأكاديمية غير متاحة مؤقتًا. يُرجى المحاولة مرة أخرى بعد دقيقة.',
      },
      { status: 503, headers },
    );
  }
  return new Response(head ? null : UNAVAILABLE_HTML, { status: 503, headers: { ...headers, 'content-type': 'text/html; charset=utf-8' } });
}

const UNAVAILABLE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>MLOps MENA Academy: temporarily unavailable</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:34rem;padding:2rem 1rem}
section{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:1.5rem;margin-bottom:1rem}
h1{font-size:1.25rem;margin:0 0 .5rem}
p{margin:0;line-height:1.6}
@media (prefers-color-scheme:dark){body{background:#0f172a;color:#e2e8f0}section{background:#1e293b;border-color:#334155}}
</style>
</head>
<body>
<main>
<section lang="en" dir="ltr">
<h1>The academy is temporarily unavailable</h1>
<p>We could not reach the academy's server. Please try again in a minute.</p>
</section>
<section lang="ar" dir="rtl">
<h1>الأكاديمية غير متاحة مؤقتًا</h1>
<p>تعذّر الوصول إلى خادم الأكاديمية. يُرجى المحاولة مرة أخرى بعد دقيقة.</p>
</section>
</main>
</body>
</html>
`;

/**
 * Whether an origin response means "the origin is down" rather than an application answer:
 * nginx's 502/504 when the app container is down or stuck, and Cloudflare's 520-530 when the
 * VPS itself can't be reached. The API answers its own errors as JSON, so those pass through.
 */
export function isOriginFailure(response: Response): boolean {
  const s = response.status;
  if (s !== 502 && s !== 504 && !(s >= 520 && s <= 530)) return false;
  return !(response.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json');
}

export type OriginOutcome = 'ok' | 'misconfigured' | 'timeout' | 'unreachable' | 'down';

/**
 * One request to the origin. Answers within the container timeouts (timeoutFor) or becomes the
 * 503 page, and so do a thrown fetch, a missing or invalid configuration and origin failures.
 * `log` gets one line per failure, never the secret or the visitor's headers.
 */
export async function fetchOrigin(
  request: Request,
  env: OriginEnv,
  opts: { fetch?: (request: Request) => Promise<Response>; log?: (message: string) => void; ms?: number } = {},
): Promise<{ response: Response; outcome: OriginOutcome }> {
  const log = opts.log ?? ((m: string) => console.error(m));
  const doFetch = opts.fetch ?? ((r: Request) => fetch(r));
  const problem = originProblem(env);
  if (problem) {
    log(`origin mode misconfigured: ${problem}; answered 503`);
    return { response: originUnavailable(request), outcome: 'misconfigured' };
  }
  const path = new URL(request.url).pathname;
  const ms = opts.ms ?? timeoutFor(request.method, path);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), ms);
  });
  try {
    const result = await Promise.race([doFetch(originRequest(request, env)), timedOut]);
    if (result === 'timeout') {
      log(`origin: no response within ${ms} ms for ${request.method} ${path}; answered 503`);
      return { response: originUnavailable(request), outcome: 'timeout' };
    }
    if (isOriginFailure(result)) {
      await result.body?.cancel();
      log(`origin down: ${result.status} for ${request.method} ${path}; answered 503`);
      return { response: originUnavailable(request), outcome: 'down' };
    }
    // Defensive: nginx never echoes it, but the secret must never reach a browser.
    if (result.headers.has(ORIGIN_AUTH_HEADER) || result.headers.has(CLIENT_IP_HEADER)) {
      const out = new Response(result.body, result);
      out.headers.delete(ORIGIN_AUTH_HEADER);
      out.headers.delete(CLIENT_IP_HEADER);
      return { response: out, outcome: 'ok' };
    }
    return { response: result, outcome: 'ok' };
  } catch (err) {
    log(`origin fetch failed for ${request.method} ${path}: ${(err as Error).name}; answered 503`);
    return { response: originUnavailable(request), outcome: 'unreachable' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Revalidates the VPS web app after an admin edit (index.ts, revalidateSite): POST
 * ORIGIN_URL/api/internal/revalidate with the secret and the revalidation token. Returns the
 * status as a string ("200" on success), like the containers' revalidate(). Never throws.
 */
export async function revalidateOrigin(
  env: OriginEnv,
  token: string,
  doFetch: (request: Request) => Promise<Response> = (r) => fetch(r),
): Promise<string> {
  const problem = originProblem(env);
  if (problem) return `misconfigured (${problem})`;
  const url = new URL(ORIGIN_REVALIDATE_PATH, env.ORIGIN_URL);
  try {
    const res = await doFetch(
      new Request(url.toString(), {
        method: 'POST',
        headers: { [ORIGIN_AUTH_HEADER]: env.ORIGIN_SHARED_SECRET!, [REVALIDATE_HEADER]: token },
        redirect: 'manual',
        ...NO_STORE,
        signal: AbortSignal.timeout(Math.min(READ_TIMEOUT_MS, 10_000)),
      }),
    );
    await res.body?.cancel();
    return String(res.status);
  } catch (err) {
    return `unreachable (${(err as Error).name})`;
  }
}
