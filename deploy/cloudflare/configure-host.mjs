/* eslint-disable no-console -- a CLI script: its output is the deploy log */
// Prepares wrangler.jsonc for one deploy target and applies the hostname chosen in that
// target's GitHub environment, so moving hosts is a variable change, not a code change.
//
//   node configure-host.mjs production
//
// Staging was removed (#131): production is the only target.
//
//   ACADEMY_HOSTNAME        optional canonical host (default: the one committed for the target)
//   ACADEMY_REDIRECT_HOSTS  optional, comma-separated hosts that 301 to the canonical one
//   SHA                     optional, the commit being deployed (the Worker var ACADEMY_RELEASE)
//   EDGE_PURGE_ZONE_ID      optional, the Cloudflare zone id of the hostname: with the Worker
//                           secret EDGE_PURGE_API_TOKEN, an admin edit purges the edge cache in
//                           every data centre (src/revalidate.ts); without it, edge copies expire
//                           within 30 s. (The revalidation secret itself, REVALIDATE_TOKEN, is an
//                           optional Worker secret: by default the Worker derives it from JOBS_TOKEN.)
//   ACADEMY_BACKEND         optional, only "origin" is accepted: the Cloudflare Containers were
//                           removed (Dec 2026), the Worker always forwards to the VPS at ORIGIN_URL
//                           (src/origin.ts; needs the Worker secret ORIGIN_SHARED_SECRET)
//   ORIGIN_URL              optional, the VPS origin (default: the one committed in wrangler.jsonc)
//
// Sets ACADEMY_ENVIRONMENT (Worker var) to the target: only production is indexed.
// Writes host, url and bucket to $GITHUB_OUTPUT (and/or $DEPLOY_OUTPUT) for the later steps.
// Rewrites wrangler.jsonc as plain JSON (comments dropped): meant for CI checkouts.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const target = process.argv[2];
if (target !== 'production') {
  console.error('Usage: node configure-host.mjs production');
  process.exit(2);
}

const file = new URL('./wrangler.jsonc', import.meta.url);
const { config, error } = ts.parseConfigFileTextToJson('wrangler.jsonc', readFileSync(file, 'utf8'));
if (error || !config) throw new Error(`Cannot parse wrangler.jsonc: ${ts.flattenDiagnosticMessageText(error?.messageText, ' ')}`);

const block = config;

const valid = (h) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h);
const host = process.env.ACADEMY_HOSTNAME?.trim() || block.vars.ACADEMY_HOSTNAME;
const aliases = (process.env.ACADEMY_REDIRECT_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim())
  .filter((h) => h && h !== host);
for (const h of [host, ...aliases]) if (!valid(h)) throw new Error(`Invalid hostname: ${h}`);

block.vars.ACADEMY_HOSTNAME = host;
// The deploy target, not a variable, says whether search engines may index this deployment.
block.vars.ACADEMY_ENVIRONMENT = target;
block.routes = [host, ...aliases].map((pattern) => ({ pattern, custom_domain: true }));
// The commit being deployed, for the Worker's logs (the app on the VPS reports its own release).
const sha = process.env.SHA?.trim();
if (sha) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new Error(`Invalid SHA: ${sha}`);
  block.vars.ACADEMY_RELEASE = sha.slice(0, 12);
}
const zone = process.env.EDGE_PURGE_ZONE_ID?.trim();
if (zone) {
  if (!/^[0-9a-f]{32}$/.test(zone)) throw new Error('EDGE_PURGE_ZONE_ID must be a Cloudflare zone id (32 hex characters)');
  block.vars.EDGE_PURGE_ZONE_ID = zone;
}
console.log(`edge purge after admin edits: ${zone ? 'zone set (needs the EDGE_PURGE_API_TOKEN secret)' : 'off (edge copies expire within 30 s)'}`);
// The containers are gone: a leftover ACADEMY_BACKEND=containers must fail the deploy, not be
// ignored (it would look like a rollback that never happened).
const backend = process.env.ACADEMY_BACKEND?.trim();
if (backend && backend !== 'origin') {
  throw new Error('ACADEMY_BACKEND must be "origin" or unset: the Cloudflare Containers were removed, the VPS is the only backend');
}
const originUrl = process.env.ORIGIN_URL?.trim();
if (originUrl) {
  const u = new URL(originUrl);
  if (u.protocol !== 'https:' || u.hostname === host || u.pathname !== '/' || u.search) {
    throw new Error('ORIGIN_URL must be https://<another host>, with no path (src/origin.ts)');
  }
  block.vars.ORIGIN_URL = u.origin;
}
console.log(`origin: ${block.vars.ORIGIN_URL}`);

writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
// GitHub Actions reads these from GITHUB_OUTPUT; build.sh (Workers Builds) from DEPLOY_OUTPUT.
for (const out of [process.env.GITHUB_OUTPUT, process.env.DEPLOY_OUTPUT]) {
  if (out) appendFileSync(out, `host=${host}\nurl=https://${host}\nbucket=${block.vars.S3_BUCKET}\n`);
}
console.log(`${target}: ${block.name} on ${host}${aliases.length ? `; redirecting ${aliases.join(', ')}` : ''}`);
