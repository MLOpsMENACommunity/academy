import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botGate, isBotPath, localeRedirect, scannerNotFound, scannerPath } from './early-answers.ts';

const req = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  new Request(`https://academy.mlopsmena.com${path}`, init);

test('scanner probes are recognised', () => {
  for (const p of [
    '/.env',
    '/.git/config',
    '/api/.env',
    '/wp-login.php',
    '/wp-admin/',
    '/WordPress/wp-includes/x',
    '/xmlrpc.php',
    '/index.PHP',
    '/backup.sql',
    '/config.yml',
    '/site.tar.gz',
    '/cgi-bin/luci',
    '/phpmyadmin/',
    '/en/.aws/credentials',
  ]) {
    assert.equal(scannerPath(p), true, p);
  }
});

test('every real path passes', () => {
  for (const p of [
    '/',
    '/en',
    '/ar/courses/llmops-program',
    '/en/courses/vendor',
    '/en/speakers/wp',
    '/en/sessions/recordings',
    '/robots.txt',
    '/sitemap.xml',
    '/favicon.ico',
    '/logo.svg',
    '/speakers/aya.webp',
    '/_next/static/chunks/app/page-abc.js',
    '/_next/static/css/a.css',
    '/_next/image',
    '/api/courses',
    '/api/media/0f8fad5b-d9cb-469f-a165-70867728950e.webp',
    '/api/calendar/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ.ics',
    '/api/certificates/GP-MLOPS-2026-01002',
    '/api/event-share/cards/AbCdEfGhIjKlMnOpQrSt_-/image.png',
    '/en/events/share/AbCdEfGhIjKlMnOpQrSt_-',
    '/en/courses/llmops/opengraph-image',
    '/.well-known/security.txt',
    '/_internal/revalidate',
  ]) {
    assert.equal(scannerPath(p), false, p);
  }
});

test('a scanner probe gets a plain 404', async () => {
  const res = scannerNotFound();
  assert.equal(res.status, 404);
  assert.equal(await res.text(), 'Not found');
});

test('paths without a locale redirect like the web middleware', () => {
  const to = (path: string, init?: { method?: string; headers?: Record<string, string> }) => {
    const res = localeRedirect(req(path, init));
    return res ? [res.status, res.headers.get('location'), res.headers.get('cache-control')] : null;
  };
  assert.deepEqual(to('/'), [307, '/en', 'private, no-store']);
  assert.deepEqual(to('/courses/llmops?ref=main-site'), [307, '/en/courses/llmops?ref=main-site', 'private, no-store']);
  assert.deepEqual(to('/', { headers: { cookie: 'NEXT_LOCALE=ar' } }), [307, '/ar', 'private, no-store']);
  assert.deepEqual(to('/sessions', { headers: { cookie: 'NEXT_LOCALE=fr' } }), [307, '/fr/sessions', 'private, no-store']);
  assert.deepEqual(to('/sessions', { headers: { cookie: 'NEXT_LOCALE=de' } }), [307, '/en/sessions', 'private, no-store']);
  assert.deepEqual(to('/', { method: 'HEAD' }), [307, '/en', 'private, no-store']);
  assert.equal(localeRedirect(req('/'))?.headers.get('vary'), 'Cookie');
});

test('everything else still goes to the web app', () => {
  for (const p of ['/ig', '/LI/courses/x', '/yt?utm_campaign=a', '/en', '/ar/courses', '/en/', '/api/courses', '/_next/static/a.js', '/_internal/revalidate', '/robots.txt', '/favicon.ico', '/courses%2Fx', '//evil.example']) {
    assert.equal(localeRedirect(req(p)), null, p);
  }
  assert.equal(localeRedirect(req('/', { method: 'POST' })), null);
});

test('bot feed: refused calls never reach the API', async () => {
  const token = 'b'.repeat(40);
  assert.equal(isBotPath('/api/bot/v1/activity'), true);
  assert.equal(isBotPath('/api/BOT/v1/activity'), true);
  assert.equal(isBotPath('/api/courses'), false);
  const off = botGate(req('/api/bot/v1/activity', { headers: { 'x-bot-token': token } }), undefined);
  assert.equal(off?.status, 404);
  assert.deepEqual(await off?.json(), { statusCode: 404, message: 'Not Found' });
  assert.equal(botGate(req('/api/bot/v1/activity'), token)?.status, 401);
  assert.equal(botGate(req('/api/bot/v1/activity', { headers: { 'x-bot-token': 'c'.repeat(40) } }), token)?.status, 401);
  assert.equal(botGate(req('/api/bot/v1/activity', { headers: { 'x-bot-token': token } }), token), null);
});
