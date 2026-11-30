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
//   SENTRY_ENVIRONMENT      optional, e.g. production
//   SHA                     optional, the commit being deployed (names the web build, and is
//                           ACADEMY_RELEASE: a new one restarts the containers)
//   EDGE_PURGE_ZONE_ID      optional, the Cloudflare zone id of the hostname: with the Worker
//                           secret EDGE_PURGE_API_TOKEN, an admin edit purges the edge cache in
//                           every data centre (src/revalidate.ts); without it, edge copies expire
//                           within 30 s. (The revalidation secret itself, REVALIDATE_TOKEN, is an
//                           optional Worker secret: by default the Worker derives it from JOBS_TOKEN.)
//   ACADEMY_BACKEND         optional, "containers" (default) or "origin": origin mode forwards every
//                           request to the VPS at ORIGIN_URL instead of the containers (src/origin.ts;
//                           needs the Worker secret ORIGIN_SHARED_SECRET). Rollback: set it back to
//                           "containers" (or delete it) and rebuild.
//   ORIGIN_URL              optional, the VPS origin (default: the one committed in wrangler.jsonc)
//
// Sets ACADEMY_ENVIRONMENT (Worker var and web build arg) to the target: only production is indexed.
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
const web = block.containers.find((c) => c.class_name === 'WebContainer');
web.image_vars = { ...web.image_vars, NEXT_PUBLIC_SITE_URL: `https://${host}`, NEXT_PUBLIC_ACADEMY_ENVIRONMENT: target };
// The commit being deployed names the web build (Next's deploymentId), so pages and assets
// of different builds can tell each other apart while a rollout replaces the containers.
const sha = process.env.SHA?.trim();
if (sha) {
  if (!/^[0-9a-f]{7,40}$/.test(sha)) throw new Error(`Invalid SHA: ${sha}`);
  web.image_vars.NEXT_DEPLOYMENT_ID = sha.slice(0, 12);
  // Also handed to both containers at start: it is part of their config hash, so a deploy of
  // new code restarts them at once instead of after the rollout (src/index.ts), and the API
  // reports it at /api/health.
  block.vars.ACADEMY_RELEASE = sha.slice(0, 12);
}
const zone = process.env.EDGE_PURGE_ZONE_ID?.trim();
if (zone) {
  if (!/^[0-9a-f]{32}$/.test(zone)) throw new Error('EDGE_PURGE_ZONE_ID must be a Cloudflare zone id (32 hex characters)');
  block.vars.EDGE_PURGE_ZONE_ID = zone;
}
console.log(`edge purge after admin edits: ${zone ? 'zone set (needs the EDGE_PURGE_API_TOKEN secret)' : 'off (edge copies expire within 30 s)'}`);
const backend = process.env.ACADEMY_BACKEND?.trim();
if (backend) {
  if (backend !== 'containers' && backend !== 'origin') throw new Error('ACADEMY_BACKEND must be "containers" or "origin"');
  block.vars.ACADEMY_BACKEND = backend;
}
const originUrl = process.env.ORIGIN_URL?.trim();
if (originUrl) {
  const u = new URL(originUrl);
  if (u.protocol !== 'https:' || u.hostname === host || u.pathname !== '/' || u.search) {
    throw new Error('ORIGIN_URL must be https://<another host>, with no path (src/origin.ts)');
  }
  block.vars.ORIGIN_URL = u.origin;
}
console.log(`backend: ${block.vars.ACADEMY_BACKEND ?? 'containers'}${block.vars.ACADEMY_BACKEND === 'origin' ? ` (${block.vars.ORIGIN_URL})` : ''}`);
const sentryEnv = process.env.SENTRY_ENVIRONMENT?.trim();
if (sentryEnv) block.vars.SENTRY_ENVIRONMENT = sentryEnv;

writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
// GitHub Actions reads these from GITHUB_OUTPUT; build.sh (Workers Builds) from DEPLOY_OUTPUT.
for (const out of [process.env.GITHUB_OUTPUT, process.env.DEPLOY_OUTPUT]) {
  if (out) appendFileSync(out, `host=${host}\nurl=https://${host}\nbucket=${block.vars.S3_BUCKET}\n`);
}
console.log(`${target}: ${block.name} on ${host}${aliases.length ? `; redirecting ${aliases.join(', ')}` : ''}`);
