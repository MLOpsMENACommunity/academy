import { cookieValue, LOCALE_COOKIE } from './edge-cache.ts';
import { tokenMatches } from './access.ts';

/**
 * Requests the Worker answers itself, so they never reach the origin (the VPS, origin.ts).
 * (Added when the app ran in Cloudflare Containers, where a bot asking for `/` or
 * `/wp-login.php` every few minutes kept the containers awake and billed all month; it still
 * saves the VPS the work.) Pure functions, so they can be tested without a Worker runtime.
 *
 *   - Scanner probes (scannerPath): WordPress, PHP, dotfiles, backups… The site has none of
 *     these, so the answer is the same 404 the web app would give, without asking it.
 *   - Paths without a locale (localeRedirect): `/`, and the main site's `/courses/<slug>` links.
 *     The web middleware only redirects them to `/<locale>/…`; the Worker does the same.
 *   - The community bot's feed (botGate) while no BOT_API_TOKEN is set, or with a wrong token:
 *     the API would refuse it anyway (apps/api/src/bot/bot-token.guard.ts).
 */

/** The locales of apps/web/src/i18n/config.ts; the first is the default. */
const LOCALES = ['en', 'ar', 'fr'] as const;
/**
 * Short source links (academy.mlopsmena.com/ig, /li, …): the web middleware turns them into the
 * page with utm_source/utm_medium (SOURCE_LINKS in packages/shared/src/site-analytics.ts, which
 * a test keeps in step with this list), so they skip this locale redirect.
 */
export const SOURCE_LINK_CODES: readonly string[] = ['ig', 'fb', 'li', 'yt', 'x', 'tt', 'gh', 'tg', 'wa', 'dc', 'nl', 'em', 'web'];

/** File types the site never serves: requests for them are scanners. */
const SCANNER_EXTENSION =
  /\.(php\d?|phtml|asp|aspx|ashx|jsp|jspx|cgi|pl|env|ini|bak|backup|old|orig|save|swp|sql|sqlite|db|mdb|log|ya?ml|cfg|conf|config|toml|tar|tgz|gz|zip|rar|7z|war|pem|key|crt)$/i;
/**
 * First path segments of other software (WordPress, admin panels…) that scanners probe for.
 * Only the first segment: the site's own first segments are fixed (en, ar, api, _next, its
 * files), while later ones are course, session or speaker slugs that an admin chooses.
 */
const SCANNER_SEGMENT = /^(wp-admin|wp-content|wp-includes|wp-json|wordpress|wp|cgi-bin|phpmyadmin|pma|myadmin|xmlrpc|vendor|actuator|owa|ecp|boaform|hnap1|telescope|solr)$/i;

/**
 * Whether a path is a scanner probe: a dotfile or dot-directory (/.env, /.git/config; not
 * /.well-known, which certificate checks may use), a file type the site never serves, or a
 * first segment of software the site doesn't run. Every real page, API route, image and feed passes.
 */
export function scannerPath(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((s) => s.startsWith('.') && s.toLowerCase() !== '.well-known')) return true;
  if (segments[0] && SCANNER_SEGMENT.test(segments[0])) return true;
  return SCANNER_EXTENSION.test(pathname);
}

/** The 404 for a scanner probe. Browsers and the edge may keep it: the answer never changes. */
export function scannerNotFound(): Response {
  return new Response('Not found', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=86400', 'x-edge-cache': 'WORKER' },
  });
}

/**
 * The web middleware's locale redirect (apps/web/src/middleware.ts), answered here: a GET or
 * HEAD for a page path without /en or /ar goes to /<locale><path>, the locale from the
 * NEXT_LOCALE cookie or English, keeping the query string. A temporary, uncacheable 307, as
 * the middleware sends (the target depends on the cookie). Null for anything else, which
 * still goes to the web app: /api, Next internals, files (a path ending in an extension, as
 * the middleware skips them), unusual paths (escapes, //), which the middleware normalises, and
 * short source links (/ig, /li, …), which the middleware tags with utm parameters.
 */
export function localeRedirect(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path.includes('%') || path.includes('//')) return null;
  const first = path.split('/')[1] ?? '';
  if ((LOCALES as readonly string[]).includes(first)) return null;
  if (first === 'api' || first.startsWith('_')) return null;
  if (SOURCE_LINK_CODES.includes(first.toLowerCase())) return null;
  if (/\.\w+$/.test(path)) return null;
  const cookie = cookieValue(request, LOCALE_COOKIE);
  const locale = (LOCALES as readonly string[]).includes(cookie ?? '') ? cookie : LOCALES[0];
  const location = `/${locale}${path === '/' ? '' : path}${url.search}`;
  return new Response(null, {
    status: 307,
    headers: { location, 'cache-control': 'private, no-store', vary: 'Cookie', 'x-edge-cache': 'WORKER' },
  });
}

/** Whether a path is the community bot's feed (/api/bot/…). Case-insensitive, as Express routes are. */
export function isBotPath(pathname: string): boolean {
  return pathname.toLowerCase().startsWith('/api/bot/');
}

/**
 * The answer for a bot-feed request that the API would refuse, or null to forward it: the same
 * 404 as the API while no token is configured, and 401 for a missing or wrong x-bot-token. The
 * API checks the token again; this only stops refused calls from waking it.
 */
export function botGate(request: Request, botToken: string | undefined): Response | null {
  if (!botToken) return Response.json({ statusCode: 404, message: 'Not Found' }, { status: 404, headers: { 'cache-control': 'no-store' } });
  if (!tokenMatches(request.headers.get('x-bot-token'), botToken)) {
    return Response.json({ statusCode: 401, message: 'Unauthorized' }, { status: 401, headers: { 'cache-control': 'no-store' } });
  }
  return null;
}
