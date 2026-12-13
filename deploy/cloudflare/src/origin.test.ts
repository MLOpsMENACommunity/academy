import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import {
  CLIENT_IP_HEADER,
  fetchOrigin,
  isOriginFailure,
  ORIGIN_AUTH_HEADER,
  ORIGIN_REVALIDATE_PATH,
  originProblem,
  originRequest,
  originUnavailable,
  revalidateOrigin,
} from './origin.ts';

const SECRET = 'a1'.repeat(32);
const env = {
  ORIGIN_URL: 'https://academy-origin.mlopsmena.com',
  ORIGIN_SHARED_SECRET: SECRET,
  ACADEMY_HOSTNAME: 'academy.mlopsmena.com',
};
const req = (path: string, init: RequestInit = {}) => new Request(`https://academy.mlopsmena.com${path}`, init);
const logs: string[] = [];
const log = (m: string) => logs.push(m);

test('the wrangler config names the origin and declares nothing that needs the paid plan', () => {
  const { config } = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.vars.ORIGIN_URL, 'https://academy-origin.mlopsmena.com');
  assert.equal(config.vars.ACADEMY_BACKEND, undefined, 'the origin is the only backend');
  // Containers, Durable Objects, a cron and email bindings are gone (free Workers plan).
  for (const key of ['containers', 'durable_objects', 'triggers', 'send_email']) assert.equal(config[key], undefined, key);
  // The containers' Durable Object classes are deleted by a migration, after the original v1.
  assert.deepEqual(config.migrations, [
    { tag: 'v1', new_sqlite_classes: ['ApiContainer', 'WebContainer'] },
    { tag: 'v2', deleted_classes: ['ApiContainer', 'WebContainer'] },
  ]);
});

test('origin configuration problems are reported without the secret', () => {
  assert.equal(originProblem(env), null);
  assert.match(originProblem({ ...env, ORIGIN_URL: undefined })!, /ORIGIN_URL/);
  assert.match(originProblem({ ...env, ORIGIN_URL: 'http://academy-origin.mlopsmena.com' })!, /https/);
  assert.match(originProblem({ ...env, ORIGIN_URL: 'https://academy.mlopsmena.com' })!, /call itself/);
  assert.match(originProblem({ ...env, ORIGIN_SHARED_SECRET: undefined })!, /ORIGIN_SHARED_SECRET/);
  assert.match(originProblem({ ...env, ORIGIN_SHARED_SECRET: 'short' })!, /ORIGIN_SHARED_SECRET/);
  const bad = 'x'.repeat(40) + '"';
  assert.ok(!originProblem({ ...env, ORIGIN_SHARED_SECRET: bad })!.includes(bad));
});

test('the origin request keeps method, path, query and body, and sets the two nginx headers', async () => {
  const visitor = req('/api/auth/login?next=%2Fen%2Fdashboard&x=1', {
    method: 'POST',
    body: '{"email":"a@b.c"}',
    headers: {
      'content-type': 'application/json',
      cookie: 'has_session=1',
      'cf-connecting-ip': '203.0.113.7',
      // A visitor trying to pass as the Worker or spoof their IP:
      'X-Origin-Auth': 'forged',
      'X-Academy-Client-IP': '6.6.6.6',
      'x-forwarded-for': '6.6.6.6',
      'x-real-ip': '6.6.6.6',
    },
  });
  const out = originRequest(visitor, env);
  assert.equal(out.url, 'https://academy-origin.mlopsmena.com/api/auth/login?next=%2Fen%2Fdashboard&x=1');
  assert.equal(out.method, 'POST');
  assert.equal(await out.text(), '{"email":"a@b.c"}');
  assert.equal(out.headers.get(ORIGIN_AUTH_HEADER), SECRET);
  assert.equal(out.headers.get(CLIENT_IP_HEADER), '203.0.113.7');
  assert.equal(out.headers.get('x-forwarded-for'), null);
  assert.equal(out.headers.get('x-real-ip'), null);
  assert.equal(out.headers.get('host'), null);
  assert.equal(out.headers.get('cookie'), 'has_session=1');
  assert.equal(out.headers.get('content-type'), 'application/json');
  assert.equal(out.headers.get('x-forwarded-host'), 'academy.mlopsmena.com');
  assert.equal(out.redirect, 'manual');
});

test('without cf-connecting-ip no client IP header is sent (nginx falls back to the connection)', () => {
  const out = originRequest(req('/en', { headers: { 'x-academy-client-ip': '6.6.6.6' } }), env);
  assert.equal(out.headers.get(CLIENT_IP_HEADER), null);
  assert.equal(out.headers.get(ORIGIN_AUTH_HEADER), SECRET);
});

test('the header names match what nginx reads and strips', () => {
  const hardening = readFileSync(new URL('../../vps/nginx/conf.d/academy-hardening.conf', import.meta.url), 'utf8');
  const auth = readFileSync(new URL('../../vps/nginx/conf.d/academy-origin-auth.conf.example', import.meta.url), 'utf8');
  const proxy = readFileSync(new URL('../../vps/nginx/snippets/academy-proxy.conf', import.meta.url), 'utf8');
  const site = readFileSync(new URL('../../vps/nginx/sites-available/academy.mlopsmena.com.conf', import.meta.url), 'utf8');
  // nginx variables: $http_ + the header name, lower case, dashes as underscores.
  const nginxVar = (h: string) => `$http_${h.replace(/-/g, '_')}`;
  assert.ok(auth.includes(nginxVar(ORIGIN_AUTH_HEADER)));
  assert.ok(hardening.includes(nginxVar(CLIENT_IP_HEADER)));
  assert.match(proxy, /proxy_set_header X-Origin-Auth "";/i);
  assert.match(proxy, /proxy_set_header X-Academy-Client-IP "";/i);
  assert.ok(site.includes(`server_name academy.mlopsmena.com ${new URL(env.ORIGIN_URL).hostname};`));
  assert.ok(site.includes(`location = ${ORIGIN_REVALIDATE_PATH}`));
});

test('an origin answer passes through untouched, redirects and app errors included', async () => {
  const cases = [
    new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } }),
    new Response(null, { status: 307, headers: { location: '/en' } }),
    new Response('{"statusCode":503,"code":"BUSY"}', { status: 503, headers: { 'content-type': 'application/json' } }),
    new Response('{"statusCode":502}', { status: 502, headers: { 'content-type': 'application/json' } }),
    new Response('{"statusCode":401}', { status: 401, headers: { 'content-type': 'application/json' } }),
  ];
  for (const original of cases) {
    let sent: Request | null = null;
    const { response, outcome } = await fetchOrigin(req('/en'), env, { fetch: async (r) => ((sent = r), original), log });
    assert.equal(outcome, 'ok');
    assert.equal(response, original);
    assert.equal(sent!.url, 'https://academy-origin.mlopsmena.com/en');
  }
});

test('origin down, unreachable, stuck or misconfigured: a bilingual 503, never the secret', async () => {
  const failures: Array<[string, (r: Request) => Promise<Response>, Partial<typeof env>?]> = [
    ['nginx 502', async () => new Response('<html>502 Bad Gateway</html>', { status: 502, headers: { 'content-type': 'text/html' } })],
    ['nginx 504', async () => new Response('<html>504</html>', { status: 504, headers: { 'content-type': 'text/html' } })],
    ['cloudflare 521', async () => new Response('error code: 521', { status: 521 })],
    ['cloudflare 530', async () => new Response('error code: 1016', { status: 530 })],
    ['thrown', async () => Promise.reject(new TypeError('Network connection lost'))],
    ['stuck', () => new Promise<Response>(() => undefined)],
    ['no secret', async () => new Response('should not be called'), { ORIGIN_SHARED_SECRET: undefined }],
  ];
  for (const [name, fetchFn, override] of failures) {
    logs.length = 0;
    const { response, outcome } = await fetchOrigin(req('/ar/courses'), { ...env, ...override }, { fetch: fetchFn, log, ms: 50 });
    assert.notEqual(outcome, 'ok', name);
    assert.equal(response.status, 503, name);
    assert.equal(response.headers.get('cache-control'), 'no-store', name);
    assert.ok(response.headers.get('retry-after'), name);
    const body = await response.text();
    assert.match(body, /temporarily unavailable/, name);
    assert.match(body, /dir="rtl"/, name);
    assert.match(body, /الأكاديمية غير متاحة مؤقتًا/, name);
    assert.ok(!body.includes(SECRET), name);
    assert.equal(logs.length, 1, name);
    assert.ok(!logs[0]!.includes(SECRET), name);
  }
});

test('an unavailable API answers JSON in both languages', async () => {
  const res = originUnavailable(req('/api/courses'));
  assert.equal(res.status, 503);
  const body = (await res.json()) as { statusCode: number; message: string; messageAr: string };
  assert.equal(body.statusCode, 503);
  assert.match(body.message, /unavailable/);
  assert.match(body.messageAr, /غير متاحة/);
  assert.equal(originUnavailable(req('/en', { method: 'HEAD' })).body, null);
});

test('only gateway failures without a JSON body count as the origin being down', () => {
  assert.equal(isOriginFailure(new Response('', { status: 502 })), true);
  assert.equal(isOriginFailure(new Response('', { status: 522 })), true);
  assert.equal(isOriginFailure(new Response('', { status: 503 })), false);
  assert.equal(isOriginFailure(new Response('', { status: 500 })), false);
  assert.equal(isOriginFailure(new Response('{}', { status: 502, headers: { 'content-type': 'application/json' } })), false);
});

test('a response header carrying the secret is never passed to the browser', async () => {
  const leaky = new Response('ok', { headers: { [ORIGIN_AUTH_HEADER]: SECRET, [CLIENT_IP_HEADER]: '1.2.3.4', 'content-type': 'text/plain' } });
  const { response } = await fetchOrigin(req('/en'), env, { fetch: async () => leaky, log });
  assert.equal(response.headers.get(ORIGIN_AUTH_HEADER), null);
  assert.equal(response.headers.get(CLIENT_IP_HEADER), null);
  assert.equal(await response.text(), 'ok');
});

test('revalidation posts to the VPS web app with the secret and the token', async () => {
  let sent: Request | null = null;
  const status = await revalidateOrigin(env, 't'.repeat(40), async (r) => ((sent = r), new Response('{}', { status: 200 })));
  assert.equal(status, '200');
  assert.equal(sent!.url, `https://academy-origin.mlopsmena.com${ORIGIN_REVALIDATE_PATH}`);
  assert.equal(sent!.method, 'POST');
  assert.equal(sent!.headers.get(ORIGIN_AUTH_HEADER), SECRET);
  assert.equal(sent!.headers.get('x-revalidate-token'), 't'.repeat(40));
  assert.equal(await revalidateOrigin(env, 't'.repeat(40), async () => Promise.reject(new TypeError('x'))), 'unreachable (TypeError)');
  assert.match(await revalidateOrigin({ ...env, ORIGIN_SHARED_SECRET: '' }, 't'.repeat(40)), /^misconfigured/);
});
