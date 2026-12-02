import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { isInternalApiPath, tokenMatches } from './access.ts';

const TOKEN = 'a'.repeat(48);

test('tokens match only exactly, and never when unset or short', () => {
  assert.equal(tokenMatches(TOKEN, TOKEN), true);
  assert.equal(tokenMatches(`${TOKEN}x`, TOKEN), false);
  assert.equal(tokenMatches(TOKEN.slice(1), TOKEN), false);
  assert.equal(tokenMatches('b'.repeat(48), TOKEN), false);
  assert.equal(tokenMatches(null, TOKEN), false);
  assert.equal(tokenMatches('', TOKEN), false);
  assert.equal(tokenMatches('', ''), false);
  assert.equal(tokenMatches('short', 'short'), false);
  assert.equal(tokenMatches('x', undefined), false);
});

test('internal API paths are blocked whatever their case (Express routes ignore case)', () => {
  for (const p of ['/api/internal/jobs/tick', '/api/Internal/jobs/tick', '/API/INTERNAL/jobs/tick', '/api/iNtErNaL/x']) {
    assert.equal(isInternalApiPath(p), true, p);
  }
  for (const p of ['/api/courses', '/api/internals', '/internal/jobs/tick', '/en/api/internal/x']) assert.equal(isInternalApiPath(p), false, p);
});

test('the Worker has no cron: the API on the VPS runs its own jobs (JOBS_ENABLED=true)', () => {
  const { config } = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.triggers, undefined);
});
