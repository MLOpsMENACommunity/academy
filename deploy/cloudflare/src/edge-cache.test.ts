import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  API_TTL,
  browserCacheControl,
  cacheKind,
  EDGE_TAG,
  FEED_TTL,
  localeCookie,
  META_TTL,
  PAGE_TTL,
  PUBLIC_FILE_TTL,
  PURGED_TTL,
  storableCacheControl,
  storedCopy,
} from './edge-cache.ts';

const req = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  new Request(`https://academy.mlopsmena.com${path}`, init);
const html = (headers: Record<string, string>, status = 200) =>
  new Response('<html></html>', { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });
const isr = { 'cache-control': 's-maxage=60, stale-while-revalidate=31535940', 'x-nextjs-cache': 'HIT' };

test('anonymous GETs of public pages are cacheable, per locale', () => {
  for (const p of ['/en', '/ar', '/fr', '/fr/courses', '/en/courses', '/ar/courses/llmops', '/en/sessions/recordings', '/en/register', '/en/courses?ref=main-site']) {
    assert.equal(cacheKind(req(p)), 'page', p);
  }
  assert.equal(cacheKind(req('/en/courses', { headers: { cookie: 'NEXT_LOCALE=ar; _ga=1' } })), 'page');
});

test('signed-in visitors always reach the container', () => {
  for (const cookie of ['access_token=abc', 'has_session=1', 'NEXT_LOCALE=en; has_session=1']) {
    assert.equal(cacheKind(req('/en/courses/llmops', { headers: { cookie } })), null, cookie);
  }
});

test('non-public API, non-GET, RSC/prefetch and private areas are never cached', () => {
  assert.equal(cacheKind(req('/api')), null);
  assert.equal(cacheKind(req('/en/courses', { method: 'HEAD' })), null);
  assert.equal(cacheKind(req('/en/courses', { method: 'POST' })), null);
  assert.equal(cacheKind(req('/en/courses', { headers: { rsc: '1' } })), null);
  assert.equal(cacheKind(req('/en/courses', { headers: { 'next-router-prefetch': '1' } })), null);
  assert.equal(cacheKind(req('/en/courses?_rsc=abc')), null);
  for (const p of ['/en/dashboard', '/ar/admin/courses', '/en/profile', '/en/onboarding', '/en/learn/x', '/en/courses/x/apply', '/en/verify-email', '/en/reset-password', '/en/waitlist/leave', '/fr/dashboard', '/fr/courses/x/apply']) {
    assert.equal(cacheKind(req(p)), null, p);
  }
  // No locale prefix: the middleware redirects by cookie.
  assert.equal(cacheKind(req('/')), null);
  assert.equal(cacheKind(req('/courses/x')), null);
});

test('build assets are cacheable for everyone', () => {
  assert.equal(cacheKind(req('/_next/static/chunks/a.js', { headers: { cookie: 'has_session=1' } })), 'asset');
  const res = new Response('x', { headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  assert.equal(storableCacheControl('asset', res), 'public, max-age=31536000, immutable');
  assert.equal(storableCacheControl('asset', new Response('x', { headers: { 'cache-control': 'public, max-age=0' } })), null);
});

test('uploaded images are cached like build assets, for everyone', () => {
  const img = '/api/media/0f8fad5b-d9cb-469f-a165-70867728950e.webp';
  assert.equal(cacheKind(req(img)), 'asset');
  assert.equal(cacheKind(req(img, { headers: { cookie: 'has_session=1; access_token=x' } })), 'asset');
  // Not an image name, a query string, a cross-origin caller or a write: straight to the API, not stored.
  for (const p of ['/api/media/x.webp', '/api/media/0f8fad5b-d9cb-469f-a165-70867728950e.svg', '/api/media/', '/api/admin/media/library', `${img}?v=2`]) {
    assert.equal(cacheKind(req(p)), null, p);
  }
  assert.equal(cacheKind(req(img, { headers: { origin: 'https://example.com' } })), null);
  assert.equal(cacheKind(req(img, { method: 'POST' })), null);
  // Stored only as the API marks it (immutable, a year); a 404 never is.
  const ok = new Response('x', { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' } });
  assert.equal(storableCacheControl('asset', ok), 'public, max-age=31536000, immutable');
  assert.equal(browserCacheControl('asset', 'public, max-age=31536000, immutable'), 'public, max-age=31536000, immutable');
  assert.equal(storableCacheControl('asset', new Response('{}', { status: 404, headers: { 'cache-control': 'public, max-age=31536000, immutable' } })), null);
});

test('only shared-cacheable, cookie-free, fresh 200 HTML is stored, capped at PAGE_TTL', () => {
  assert.equal(storableCacheControl('page', html(isr)), `public, max-age=0, s-maxage=${PAGE_TTL}`);
  assert.equal(storableCacheControl('page', html({ ...isr, 'cache-control': 's-maxage=30, stale-while-revalidate=1' })), 'public, max-age=0, s-maxage=30');
  assert.equal(storableCacheControl('page', html({ 'cache-control': 's-maxage=300' })), `public, max-age=0, s-maxage=${PAGE_TTL}`);
  // Dynamic (per-request) pages.
  assert.equal(storableCacheControl('page', html({ 'cache-control': 'private, no-cache, no-store, max-age=0, must-revalidate' })), null);
  // Anything that sets a cookie other than NEXT_LOCALE alone (see the first-visit test below).
  assert.equal(storableCacheControl('page', html({ ...isr, 'set-cookie': 'session=abc; Path=/' })), null);
  // Not found / errors / redirects.
  assert.equal(storableCacheControl('page', html(isr, 404)), null);
  assert.equal(storableCacheControl('page', html(isr, 500)), null);
  assert.equal(storableCacheControl('page', new Response(null, { status: 307, headers: isr })), null);
  // A stale ISR copy (being regenerated).
  assert.equal(storableCacheControl('page', html({ ...isr, 'x-nextjs-cache': 'STALE' })), null);
  // No caching headers at all.
  assert.equal(storableCacheControl('page', html({})), null);
  // Not HTML.
  assert.equal(storableCacheControl('page', new Response('{}', { headers: { ...isr, 'content-type': 'application/json' } })), null);
});

test('pages served from the edge still remember the locale like the middleware does', () => {
  assert.equal(localeCookie(req('/ar/courses')), 'NEXT_LOCALE=ar; Path=/; Max-Age=31536000; SameSite=Lax');
  assert.equal(localeCookie(req('/ar/courses', { headers: { cookie: 'NEXT_LOCALE=en' } })), 'NEXT_LOCALE=ar; Path=/; Max-Age=31536000; SameSite=Lax');
  assert.equal(localeCookie(req('/en/courses', { headers: { cookie: 'NEXT_LOCALE=en' } })), null);
});

const withCookies = (cookies: string[]) => {
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', ...isr });
  for (const c of cookies) headers.append('set-cookie', c);
  return new Response('<html>page</html>', { status: 200, headers });
};

test('first visits (only the middleware NEXT_LOCALE cookie) are stored, without the cookie', async () => {
  const visitorResponse = withCookies(['NEXT_LOCALE=ar; Path=/; Max-Age=31536000; SameSite=lax']);
  const cc = storableCacheControl('page', visitorResponse);
  assert.equal(cc, `public, max-age=0, s-maxage=${PAGE_TTL}`);
  const stored = storedCopy(visitorResponse.clone(), cc!);
  assert.equal(stored.headers.get('set-cookie'), null);
  assert.equal(stored.headers.get('cache-control'), cc);
  assert.equal(await stored.text(), '<html>page</html>');
  // The visitor's own response (the miss) still carries the cookie...
  assert.match(visitorResponse.headers.get('set-cookie') ?? '', /^NEXT_LOCALE=ar;/);
  // ...and a later hit for a first-time visitor gets it from the Worker.
  assert.equal(localeCookie(req('/ar/courses')), 'NEXT_LOCALE=ar; Path=/; Max-Age=31536000; SameSite=Lax');
});

test('NEXT_LOCALE plus any other cookie is never stored', () => {
  assert.equal(storableCacheControl('page', withCookies(['NEXT_LOCALE=en; Path=/', 'other=1; Path=/'])), null);
  assert.equal(storableCacheControl('page', withCookies(['other=1; Path=/', 'NEXT_LOCALE=en; Path=/'])), null);
  // Assets never carry cookies into the cache, NEXT_LOCALE or not.
  const asset = new Response('x', { headers: { 'cache-control': 'public, max-age=31536000, immutable', 'set-cookie': 'NEXT_LOCALE=en' } });
  assert.equal(storableCacheControl('asset', asset), null);
});

// ---- Public API reads

const json = (headers: Record<string, string>, status = 200, body = '[]') =>
  new Response(body, { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
const apiPublic = { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=300' };

test('anonymous GETs of the public catalog API are cacheable', () => {
  for (const p of [
    '/api/courses',
    '/api/courses?level=BEGINNER',
    '/api/courses/slugs',
    '/api/courses/llmops',
    '/api/events',
    '/api/events/redis-for-semantic-caching',
    '/api/speakers',
    '/api/speakers/aya-nasser-salama',
    '/api/recordings',
    '/api/recordings?topic=python',
    '/api/recordings/search?q=k8s',
    '/api/settings/public',
  ]) {
    assert.equal(cacheKind(req(p)), 'api', p);
  }
  // Unrelated cookies don't matter.
  assert.equal(cacheKind(req('/api/courses', { headers: { cookie: 'NEXT_LOCALE=ar; _ga=1' } })), 'api');
});

test('the API is never cached for a session, a cross-origin caller, or anything personal', () => {
  for (const cookie of ['access_token=abc', 'has_session=1791556000', 'refresh_token=x', 'NEXT_LOCALE=en; has_session=1']) {
    assert.equal(cacheKind(req('/api/courses', { headers: { cookie } })), null, cookie);
    assert.equal(cacheKind(req('/api/events/x', { headers: { cookie } })), null, cookie);
  }
  assert.equal(cacheKind(req('/api/courses', { headers: { origin: 'https://example.com' } })), null);
  assert.equal(cacheKind(req('/api/courses', { headers: { authorization: 'Bearer x' } })), null);
  for (const p of [
    '/api/auth/me',
    '/api/notifications/unread-count',
    '/api/me/events',
    '/api/me/applications',
    '/api/courses/llmops/my-status',
    // Private courses: the existence check and my list are never kept at the edge.
    '/api/courses/llmops/private',
    '/api/me/private-courses',
    '/api/events/x/calendar.ics',
    '/api/learn/llmops',
    '/api/admin/courses',
    '/api/health',
    '/api/health/live',
    '/api/calendar/feed/secret-token.ics',
    '/api/courses/../admin',
    '/api/courses/UPPER',
  ]) {
    assert.equal(cacheKind(req(p)), null, p);
  }
  for (const method of ['POST', 'PUT', 'DELETE', 'HEAD']) assert.equal(cacheKind(req('/api/courses', { method })), null, method);
});

test('only what the API marked public is stored, capped at API_TTL', () => {
  assert.equal(storableCacheControl('api', json(apiPublic)), `public, max-age=0, s-maxage=${API_TTL}`);
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'public, s-maxage=30' })), 'public, max-age=0, s-maxage=30');
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'public, s-maxage=600' })), `public, max-age=0, s-maxage=${API_TTL}`);
  // Signed-in or personal answers (the API marks them private).
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'private, no-store' })), null);
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'private, no-cache' })), null);
  // The old browser-only header, or nothing: not for the edge.
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'public, max-age=60' })), null);
  assert.equal(storableCacheControl('api', json({})), null);
  // Anything that sets a cookie, even with public headers.
  assert.equal(storableCacheControl('api', json({ ...apiPublic, 'set-cookie': 'NEXT_LOCALE=en; Path=/' })), null);
  // Errors, busy answers, non-JSON.
  for (const status of [404, 429, 500, 503]) assert.equal(storableCacheControl('api', json(apiPublic, status)), null, String(status));
  assert.equal(storableCacheControl('api', new Response('x', { headers: { ...apiPublic, 'content-type': 'text/calendar' } })), null);
});

test('with the purge configured, pages and API reads are kept PURGED_TTL; nothing else changes', () => {
  assert.equal(storableCacheControl('page', html(isr), true), `public, max-age=0, s-maxage=${PURGED_TTL}`);
  assert.equal(storableCacheControl('page', html({ 'cache-control': 's-maxage=30' }), true), `public, max-age=0, s-maxage=${PURGED_TTL}`);
  assert.equal(storableCacheControl('api', json(apiPublic), true), `public, max-age=0, s-maxage=${PURGED_TTL}`);
  // Still never stored: private, cookies, errors, stale ISR copies, non-public API answers.
  assert.equal(storableCacheControl('page', html({ 'cache-control': 'private, no-cache, no-store, max-age=0, must-revalidate' }), true), null);
  assert.equal(storableCacheControl('page', html({ ...isr, 'set-cookie': 'session=abc; Path=/' }), true), null);
  assert.equal(storableCacheControl('page', html(isr, 500), true), null);
  assert.equal(storableCacheControl('page', html({ ...isr, 'x-nextjs-cache': 'STALE' }), true), null);
  assert.equal(storableCacheControl('page', html({}), true), null);
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'private, no-store' }), true), null);
  assert.equal(storableCacheControl('api', json({ 'cache-control': 'public, max-age=60' }), true), null);
  // Assets keep their own header either way.
  const asset = new Response('x', { headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  assert.equal(storableCacheControl('asset', asset, true), 'public, max-age=31536000, immutable');
});

test('browsers always revalidate cached pages and API answers; assets keep their header', () => {
  assert.equal(browserCacheControl('page', 'public, max-age=14400, s-maxage=60'), 'public, max-age=0, must-revalidate');
  assert.equal(browserCacheControl('api', 'public, max-age=14400, s-maxage=60'), 'public, max-age=0, must-revalidate');
  assert.equal(browserCacheControl('asset', 'public, max-age=31536000, immutable'), 'public, max-age=31536000, immutable');
});

const FEED_TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ012-_45';
const feedPath = `/api/calendar/${FEED_TOKEN}.ics`;
const ics = (headers: Record<string, string> = {}, status = 200) =>
  new Response('BEGIN:VCALENDAR', { status, headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=900', ...headers } });

test('calendar feed polls are cacheable by their own URL, whatever cookies come along', () => {
  assert.equal(FEED_TOKEN.length, 43);
  assert.equal(cacheKind(req(feedPath)), 'feed');
  // The body depends only on the token: a browser opening the link while signed in gets the same.
  assert.equal(cacheKind(req(feedPath, { headers: { cookie: 'has_session=1; access_token=x' } })), 'feed');
  for (const p of [
    `${feedPath}?x=1`,
    `/api/calendar/${FEED_TOKEN.slice(1)}.ics`,
    `/api/calendar/${FEED_TOKEN}`,
    `/api/calendar/${FEED_TOKEN}.ics/x`,
    '/api/calendar/feed/secret-token.ics',
    '/api/me/calendar-feed',
  ]) {
    assert.equal(cacheKind(req(p)), null, p);
  }
  assert.equal(cacheKind(req(feedPath, { headers: { origin: 'https://example.com' } })), null);
  assert.equal(cacheKind(req(feedPath, { headers: { authorization: 'Bearer x' } })), null);
  for (const method of ['POST', 'HEAD']) assert.equal(cacheKind(req(feedPath, { method })), null, method);
});

test('a calendar feed is stored FEED_TTL only when the purge can revoke it', () => {
  assert.equal(storableCacheControl('feed', ics(), true), `public, max-age=0, s-maxage=${FEED_TTL}`);
  // Without the purge a reset link could keep answering from the edge: never stored.
  assert.equal(storableCacheControl('feed', ics(), false), null);
  // Reset or unknown links (404), throttling (429), errors, cookies, no-store, other bodies.
  for (const status of [404, 429, 500]) assert.equal(storableCacheControl('feed', ics({}, status), true), null, String(status));
  assert.equal(storableCacheControl('feed', ics({ 'set-cookie': 'a=b' }), true), null);
  assert.equal(storableCacheControl('feed', ics({ 'cache-control': 'no-store' }), true), null);
  assert.equal(storableCacheControl('feed', ics({ 'content-type': 'application/json' }), true), null);
  // Calendar apps keep getting the API's own header; the stored copy is purgeable.
  assert.equal(browserCacheControl('feed', `public, max-age=0, s-maxage=${FEED_TTL}`), 'private, max-age=900');
  assert.equal(storedCopy(ics(), 'public, max-age=0, s-maxage=1800', 'feed').headers.get('cache-tag'), EDGE_TAG);
});

test("the site's own public files are cached for everyone, a day at the edge", () => {
  for (const p of ['/logo.svg', '/logo-mark.png', '/favicon.ico', '/favicon-32.png', '/apple-touch-icon.png', '/speakers/sameh-amin.webp']) {
    assert.equal(cacheKind(req(p)), 'file', p);
    assert.equal(cacheKind(req(p, { headers: { cookie: 'has_session=1; access_token=x' } })), 'file', p);
  }
  for (const p of ['/logo.svg?v=2', '/speakers/x.png', '/other.svg', '/logo.png', '/speakers/']) {
    assert.equal(cacheKind(req(p)), null, p);
  }
  assert.equal(cacheKind(req('/logo.svg', { method: 'POST' })), null);
  const img = (type: string, status = 200, headers: Record<string, string> = {}) =>
    new Response('x', { status, headers: { 'content-type': type, 'cache-control': 'public, max-age=0', ...headers } });
  assert.equal(storableCacheControl('file', img('image/svg+xml')), `public, max-age=0, s-maxage=${PUBLIC_FILE_TTL}`);
  assert.equal(storableCacheControl('file', img('image/webp')), `public, max-age=0, s-maxage=${PUBLIC_FILE_TTL}`);
  // A 404 page, an error or anything that sets a cookie is never stored.
  assert.equal(storableCacheControl('file', img('text/html', 404)), null);
  assert.equal(storableCacheControl('file', img('text/html')), null);
  assert.equal(storableCacheControl('file', img('image/png', 500)), null);
  assert.equal(storableCacheControl('file', img('image/png', 200, { 'set-cookie': 'a=1' })), null);
  assert.equal(browserCacheControl('file', 'public, max-age=0'), 'public, max-age=3600');
  // Not tagged: an admin edit doesn't change them.
  assert.equal(storedCopy(img('image/png'), 'x', 'file').headers.get('cache-tag'), null);
});

test('robots.txt and sitemap.xml are kept an hour for everyone, and purged with the pages', () => {
  for (const p of ['/robots.txt', '/sitemap.xml']) {
    assert.equal(cacheKind(req(p)), 'meta', p);
    assert.equal(cacheKind(req(p, { headers: { cookie: 'has_session=1' } })), 'meta', p);
    assert.equal(cacheKind(req(`${p}?x=1`)), null, p);
    assert.equal(cacheKind(req(p, { method: 'POST' })), null, p);
  }
  const file = (type: string, status = 200, headers: Record<string, string> = {}) =>
    new Response('x', { status, headers: { 'content-type': type, 'cache-control': 'public, max-age=0, must-revalidate', ...headers } });
  assert.equal(storableCacheControl('meta', file('text/plain')), `public, max-age=0, s-maxage=${META_TTL}`);
  assert.equal(storableCacheControl('meta', file('application/xml')), `public, max-age=0, s-maxage=${META_TTL}`);
  assert.equal(storableCacheControl('meta', file('text/html')), null);
  assert.equal(storableCacheControl('meta', file('application/xml', 500)), null);
  assert.equal(storableCacheControl('meta', file('application/xml', 200, { 'set-cookie': 'a=1' })), null);
  assert.equal(browserCacheControl('meta', 'public, max-age=0, must-revalidate'), 'public, max-age=3600');
  assert.equal(storedCopy(file('application/xml'), 'x', 'meta').headers.get('cache-tag'), EDGE_TAG);
});

test('event share images are never stored at the edge, so a deleted card answers 404 at once', () => {
  assert.equal(cacheKind(req('/api/event-share/cards/AbCdEfGhIjKlMnOpQrSt_-/image.png')), null);
  assert.equal(cacheKind(req('/api/event-share/cards/AbCdEfGhIjKlMnOpQrSt_-')), null);
  // The page is a page, but it is rendered per request (private, no-store), which is never stored.
  assert.equal(storableCacheControl('page', html({ 'cache-control': 'private, no-cache, no-store, max-age=0, must-revalidate' })), null);
});
