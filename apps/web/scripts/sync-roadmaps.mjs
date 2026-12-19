// Copies the open-source roadmaps from the MLOps MENA website's CMS (admin.mlopsmena.com, the
// "Roadmaps" collection that mlopsmena.com/roadmaps is built from) into
// apps/web/src/content/roadmaps/<slug>.md: one Markdown file per published roadmap, its overview
// (English and Arabic, CMS order) in the front matter and the English body unchanged below it.
//
// Never edit the copies here: change the roadmap in the CMS, then run this script and commit.
//
// The academy's Arabic translations of the bodies (src/content/roadmaps/ar/<slug>.md) are not
// in the CMS and this script never writes them. Each records the hash of the English body it
// translates (`source:`); the script lists the ones a sync made out of date, and those pages
// show the English body in Arabic until the translation and its hash are updated.
//
//   pnpm roadmaps:sync                          fetch https://admin.mlopsmena.com/api/public/content
//   pnpm roadmaps:sync --check                  exit 1 if the copies differ, change nothing
//   CMS_API_URL=http://localhost:8787 pnpm roadmaps:sync     another CMS (e.g. the website's local one)
//   pnpm roadmaps:sync --file snapshot.json     a saved /api/public/content answer, offline
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const check = args.includes('--check');
const fileArg = args.indexOf('--file');
const file = fileArg === -1 ? null : args[fileArg + 1];
if (fileArg !== -1 && !file) {
  console.error('usage: pnpm roadmaps:sync [--check] [--file snapshot.json]');
  process.exit(2);
}
const api = (process.env.CMS_API_URL ?? 'https://admin.mlopsmena.com').replace(/\/+$/, '');
const to = fileURLToPath(new URL('../src/content/roadmaps/', import.meta.url));

function die(message) {
  console.error(`roadmaps:sync: ${message}`);
  process.exit(1);
}

async function load() {
  // INIT_CWD: where pnpm was run from, so a relative path means what the caller typed.
  if (file)
    return JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), 'utf8'));
  const url = `${api}/api/public/content`;
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) }).catch((err) =>
    die(`could not reach ${url} (${err.message})`),
  );
  if (!res.ok) die(`${url} answered ${res.status}`);
  return res.json();
}

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const bilingual = (v, field, slug) => {
  if (!v || !isText(v.en)) die(`roadmap ${slug}: ${field}.en is missing`);
  return { en: v.en.trim(), ar: isText(v.ar) ? v.ar.trim() : v.en.trim() };
};
// A JSON string is a valid YAML double-quoted scalar, so every value round-trips through gray-matter.
const q = (s) => JSON.stringify(s);
const FIELDS = ['title', 'tagline', 'level', 'duration', 'commitment', 'audience'];

/** One roadmap as the Markdown file the academy reads (lib/roadmaps.ts). */
function toMarkdown(r, order) {
  const slug = r.slug;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '')) die(`invalid slug ${q(slug)}`);
  if (!isText(r.body)) die(`roadmap ${slug}: empty body`);
  const f = Object.fromEntries(FIELDS.map((k) => [k, bilingual(r[k], k, slug)]));
  const accent = ['cyan', 'amber', 'violet'].includes(r.accent) ? r.accent : 'cyan';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.published ?? ''))
    die(`roadmap ${slug}: published must be yyyy-mm-dd`);
  const phases = (r.phaseTitlesAr ?? []).filter((p) => isText(p?.label) && isText(p?.titleAr));
  return [
    '---',
    `title: ${q(f.title.en)}`,
    `tagline: ${q(f.tagline.en)}`,
    `accent: ${q(accent)}`,
    `level: ${q(f.level.en)}`,
    `duration: ${q(f.duration.en)}`,
    `commitment: ${q(f.commitment.en)}`,
    `published: ${q(r.published)}`,
    `sourceUrl: ${q(isText(r.sourceUrl) ? r.sourceUrl.trim() : '')}`,
    `audience: ${q(f.audience.en)}`,
    `order: ${order}`,
    'ar:',
    ...FIELDS.map((k) => `  ${k}: ${q(f[k].ar)}`),
    phases.length ? '  phases:' : '  phases: {}',
    ...phases.map((p) => `    ${q(p.label.trim())}: ${q(p.titleAr.trim())}`),
    '---',
    '',
    r.body.replace(/\r\n/g, '\n').trim(),
    '',
  ].join('\n');
}

const data = await load();
if (!Array.isArray(data?.roadmaps)) die('the answer has no roadmaps list');
const published = data.roadmaps
  .filter((r) => (r.status ?? 'published') === 'published')
  .sort(
    (a, b) =>
      (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.slug).localeCompare(String(b.slug)),
  );
if (published.length === 0) die('no published roadmaps (refusing to delete every copy)');

const wanted = new Map(published.map((r, i) => [`${r.slug}.md`, toMarkdown(r, i + 1)]));
if (wanted.size !== published.length) die('two roadmaps share a slug');
if (!check) mkdirSync(to, { recursive: true });
const changed = [];
for (const [name, content] of wanted) {
  const target = join(to, name);
  const exists = existsSync(target);
  if (exists && readFileSync(target, 'utf8') === content) continue;
  changed.push(`${exists ? '~' : '+'} ${name}`);
  if (!check) writeFileSync(target, content);
}
const local = existsSync(to) ? readdirSync(to).filter((f) => f.endsWith('.md')) : [];
for (const name of local.filter((f) => !wanted.has(f)).sort()) {
  changed.push(`- ${name}`);
  if (!check) rmSync(join(to, name));
}

// The same hash as roadmapSourceHash in src/lib/roadmaps.ts.
const sourceHash = (body) =>
  createHash('sha256').update(body.replace(/\r\n/g, '\n').trim()).digest('hex').slice(0, 16);
const stale = [];
for (const r of published) {
  const target = join(to, 'ar', `${r.slug}.md`);
  if (!existsSync(target)) continue;
  const m = /^source:\s*"?([0-9a-f]+)"?\s*$/m.exec(readFileSync(target, 'utf8'));
  if (m?.[1] !== sourceHash(r.body)) stale.push(`ar/${r.slug}.md (source: ${sourceHash(r.body)})`);
}
if (stale.length > 0) {
  console.warn(
    `roadmaps:sync: these Arabic translations no longer match the English body, so the Arabic pages show English until they are updated:\n${stale.join('\n')}`,
  );
}

const source = file ?? api;
if (changed.length === 0) {
  // eslint-disable-next-line no-console -- CLI output
  console.log(`roadmaps:sync: ${wanted.size} roadmaps, identical to ${source}`);
} else if (check) {
  die(`out of date with ${source}:\n${changed.join('\n')}`);
} else {
  // eslint-disable-next-line no-console -- CLI output
  console.log(
    `roadmaps:sync: ${changed.length} file(s) updated from ${source}:\n${changed.join('\n')}`,
  );
}
