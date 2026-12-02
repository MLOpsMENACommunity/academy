import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LONG_TIMEOUT_MS, READ_TIMEOUT_MS, timeoutFor } from './timeouts.ts';

test('timeouts: reads get a slow render; writes and admin exports wait as long as the API', () => {
  assert.equal(timeoutFor('GET', '/api/courses'), READ_TIMEOUT_MS);
  assert.equal(timeoutFor('HEAD', '/en/courses'), READ_TIMEOUT_MS);
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(timeoutFor(m, '/api/me/profile'), LONG_TIMEOUT_MS, m);
  assert.equal(timeoutFor('GET', '/api/admin/students/export.csv'), LONG_TIMEOUT_MS);
  assert.ok(READ_TIMEOUT_MS > 20_000 && READ_TIMEOUT_MS <= 30_000);
  // Never shorter than the API's own request timeout (120 s): no "try again" for a write still running.
  assert.equal(LONG_TIMEOUT_MS, 120_000);
});
