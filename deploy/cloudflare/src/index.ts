import { isInternalApiPath, tokenMatches } from './access';
import { browserCacheControl, cacheKind, EDGE_TAG, localeCookie, storableCacheControl, storedCopy, type CacheKind } from './edge-cache';
import { botGate, isBotPath, localeRedirect, scannerNotFound, scannerPath } from './early-answers';
import { fetchOrigin, revalidateOrigin } from './origin';
import { isRevalidateRequest, purgeRequest, REVALIDATE_HEADER, revalidateToken } from './revalidate';
import { disallowAllRobots, isProduction, withNoindex } from './robots';

/**
 * Entry Worker for academy on Cloudflare. The app runs on the VPS (deploy/vps/); this Worker
 * sits in front of it:
 *
 *   https://<host>/*      ->  fetched from ORIGIN_URL (the VPS, behind nginx) with the shared
 *                             secret and the visitor's IP (origin.ts); nginx splits /api (NestJS)
 *                             from the rest (Next.js) there
 *   http://*, other hosts ->  301/308 to https://<host>
 *   scanners, `/`, refused bot calls -> answered by the Worker itself (early-answers.ts)
 *   POST /_internal/revalidate      -> revalidates the VPS web app and purges the edge (revalidate.ts)
 *   not production        ->  robots.txt "Disallow: /", X-Robots-Tag: noindex on everything (robots.ts)
 *
 * Anonymous page views of static/ISR pages, and anonymous reads of the public catalog API,
 * are answered from Cloudflare's edge cache when possible: see edge-cache.ts for exactly
 * what is and isn't cached. Origin failures and stuck requests become a 503 with
 * Retry-After, never a hang or an opaque 500: see origin.ts.
 *
 * No Container, Durable Object, email binding or cron: the Worker runs on the free Workers
 * plan. The scheduled jobs run inside the API on the VPS (JOBS_ENABLED=true).
 * Secrets come from `wrangler secret put` (or the release workflow's `wrangler secret bulk`).
 */
export interface Env {
  // vars
  /** "production" or anything else (set by configure-host.mjs). Only production is indexed. */
  ACADEMY_ENVIRONMENT?: string;
  ACADEMY_HOSTNAME: string;
  /** The deployed commit (set by configure-host.mjs from SHA). */
  ACADEMY_RELEASE?: string;
  /** The VPS behind nginx, e.g. https://academy-origin.mlopsmena.com (origin.ts). */
  ORIGIN_URL?: string;
  /** Optional var (configure-host.mjs): the zone of ACADEMY_HOSTNAME, for purging the edge cache after an edit. */
  EDGE_PURGE_ZONE_ID?: string;
  // secrets
  /** Sent as X-Origin-Auth, must equal ORIGIN_SHARED_SECRET on the VPS (origin.ts). */
  ORIGIN_SHARED_SECRET?: string;
  /** Optional: the revalidation secret, equal to the VPS's (otherwise derived from JOBS_TOKEN, see revalidate.ts). */
  REVALIDATE_TOKEN?: string;
  JOBS_TOKEN?: string;
  /** Optional: lets the community bot read /api/bot/v1/activity (early-answers.ts). */
  BOT_API_TOKEN?: string;
  /** Optional secret: a Cloudflare API token with Zone → Cache Purge on that zone. */
  EDGE_PURGE_API_TOKEN?: string;
}

function withHeaders(response: Response, set: Record<string, string | null>, append: Record<string, string | null> = {}): Response {
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(set)) if (v !== null) out.headers.set(k, v);
  for (const [k, v] of Object.entries(append)) if (v) out.headers.append(k, v);
  return out;
}

/** One request to the VPS (origin.ts): its answer, or a 503 page when it can't answer. */
async function fromOrigin(request: Request, env: Env): Promise<Response> {
  return (await fetchOrigin(request, env)).response;
}

/** One request through the edge cache, where edge-cache.ts allows it; otherwise straight to the origin. */
async function throughEdgeCache(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const kind: CacheKind | null = cacheKind(request);
  if (!kind) return withHeaders(await fromOrigin(request, env), { 'x-edge-cache': 'BYPASS' });

  const cache = caches.default;
  // Only the URL: never the visitor's cookies or other headers.
  const key = new Request(request.url, { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) {
    const out = withHeaders(
      hit,
      { 'x-edge-cache': 'HIT', 'cache-control': browserCacheControl(kind, hit.headers.get('cache-control')) },
      { 'set-cookie': kind === 'page' ? localeCookie(request) : null },
    );
    // The purge tag is for Cloudflare, not for visitors.
    out.headers.delete('cache-tag');
    return out;
  }

  const response = await fromOrigin(request, env);
  // With the purge configured an edit clears every copy, so copies can live much longer (edge-cache.ts).
  const cacheControl = storableCacheControl(kind, response, purgeRequest(env, EDGE_TAG) !== null);
  if (!cacheControl) return withHeaders(response, { 'x-edge-cache': 'MISS' });
  // Stored without Set-Cookie; the visitor still gets the response as the origin sent it.
  const stored = storedCopy(response.clone(), cacheControl, kind);
  ctx.waitUntil(cache.put(key, stored));
  return withHeaders(response, { 'x-edge-cache': 'MISS', 'cache-control': browserCacheControl(kind, response.headers.get('cache-control')) });
}

/**
 * POST /_internal/revalidate from the API after an admin edit (revalidate.ts): the VPS web app
 * drops its cached pages, then the edge copies are purged, in that order (purging first could
 * let a visitor put a page from a not-yet-revalidated web app back at the edge).
 */
async function revalidateSite(request: Request, env: Env): Promise<Response> {
  const token = await revalidateToken(env);
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
  if (!token || !tokenMatches(request.headers.get(REVALIDATE_HEADER), token)) return new Response('Forbidden', { status: 403 });
  // One web app on the VPS; nginx lets this through only with the secret (origin.ts).
  const web: Record<string, string> = { origin: await revalidateOrigin(env, token) };
  let edge = 'not configured: edge copies expire within 30 s';
  const purge = purgeRequest(env, EDGE_TAG);
  if (purge) {
    try {
      const res = await fetch(purge);
      edge = res.ok ? 'purged' : `purge failed (${res.status})`;
      await res.body?.cancel();
    } catch (err) {
      edge = `purge failed (${(err as Error).name})`;
    }
  }
  const failed = web.origin !== '200' || edge.startsWith('purge failed');
  if (failed) console.warn(`revalidate: ${JSON.stringify({ web, edge })}`);
  return Response.json({ web, edge }, { headers: { 'cache-control': 'no-store' } });
}

/** Routes one request. Non-production deployments are kept out of search engines in fetch() below. */
async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  // Old or alternative hostnames redirect to the canonical one, and plain http to https. Some
  // calendar clients turn webcal:// into http://, and the private feed URL is a bearer
  // credential: the redirect answers before anything reaches the API.
  if (url.hostname !== env.ACADEMY_HOSTNAME || url.protocol === 'http:') {
    url.hostname = env.ACADEMY_HOSTNAME;
    url.protocol = 'https:';
    url.port = '';
    const permanent = request.method === 'GET' || request.method === 'HEAD' ? 301 : 308;
    return Response.redirect(url.toString(), permanent);
  }
  if (isRevalidateRequest(request)) return revalidateSite(request, env);
  // Answered here without asking the origin (early-answers.ts).
  if (scannerPath(url.pathname)) return scannerNotFound();
  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
  if (isApi && isInternalApiPath(url.pathname)) {
    // Internal endpoints are never reachable from outside. Same body as the API's own 404.
    return Response.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
  }
  if (isApi && isBotPath(url.pathname)) {
    const refused = botGate(request, env.BOT_API_TOKEN);
    if (refused) return refused;
  }
  // API: anonymous public catalog reads through the edge cache, everything else straight through.
  if (isApi) return throughEdgeCache(request, env, ctx);
  return localeRedirect(request) ?? throughEdgeCache(request, env, ctx);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (isProduction(env.ACADEMY_ENVIRONMENT)) return route(request, env, ctx);
    // Anything not production: never indexed. See robots.ts.
    if (new URL(request.url).pathname === '/robots.txt') return disallowAllRobots();
    return withNoindex(await route(request, env, ctx));
  },
} satisfies ExportedHandler<Env>;
