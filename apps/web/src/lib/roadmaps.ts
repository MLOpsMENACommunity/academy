import 'server-only';
import type { Locale } from '@academy/shared';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import type { Translate } from '@/i18n/translator';
import { community } from './site';

/**
 * The open-source roadmaps, read from src/content/roadmaps/*.md at build time.
 *
 * Those files are written by `pnpm roadmaps:sync` from the website's CMS (admin.mlopsmena.com,
 * where the roadmaps are written; mlopsmena.com/roadmaps is built from the same collection):
 * the English and Arabic overview and the CMS order in the front matter, the English body below.
 * The parsing below is a port of the website's src/lib/roadmaps.ts, so both sites show
 * the same phases, resource counts and heading anchors.
 *
 * The Arabic translation of a body lives beside them in src/content/roadmaps/ar/<slug>.md,
 * written here in the academy (the CMS has only the English body): `pnpm roadmaps:sync`
 * never touches that folder. Its front matter's `source` is the hash of the English body it
 * translates (roadmapSourceHash); once the CMS changes the English, the hashes differ and the
 * Arabic page falls back to the English body until the translation is updated.
 *
 * Pages only: never imported by client components (it reads the file system).
 */
const DIR = path.join(process.cwd(), 'src', 'content', 'roadmaps');
const AR_DIR = path.join(DIR, 'ar');

/** The website's accent per roadmap; mapped to the academy's logo tints in components/roadmaps. */
export type Accent = 'cyan' | 'amber' | 'violet';

export interface RoadmapPhase {
  /** "Phase 0", "Specialization 3": the English label, also used to look up translations. */
  label: string;
  title: string;
  /** "Month 1-2", or '' (the specializations have none). */
  when: string;
  /** The heading's anchor in the rendered body (rehype-slug). */
  id: string;
}

export interface RoadmapMeta {
  slug: string;
  title: string;
  tagline: string;
  accent: Accent;
  level: string;
  duration: string;
  commitment: string;
  /** ISO date (yyyy-mm-dd) of the original article. */
  published: string;
  /** The original LinkedIn article, or '' (the roadmaps first published on mlopsmena.com have none). */
  sourceUrl: string;
  audience: string;
  /** The "## Phase 0 — Foundations (Month 1-2)" headings, for the timeline strip and the contents. */
  phases: RoadmapPhase[];
  /** Bulleted links ("- [title](url)"), counted the way the website counts them. */
  resourceCount: number;
}

export interface Roadmap extends RoadmapMeta {
  html: string;
}

/**
 * The Arabic overview from the front matter's `ar:` block. As on the website, only the overview
 * is translated: the body is English in both languages.
 */
export interface RoadmapArabic {
  title: string;
  tagline: string;
  level: string;
  duration: string;
  commitment: string;
  audience: string;
  /** Keyed by the English heading label ("Phase 0", "Specialization 3"), never by position. */
  phases: Record<string, string>;
}

/** A hast node, narrowed to the little this file touches. */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/**
 * Sends every off-site link to a new tab (as the website does): a roadmap is a long
 * reading list, and following a link in the same tab loses the reader's place.
 */
function rehypeExternalLinks() {
  return (tree: HastNode) => {
    const visit = (node: HastNode) => {
      if (node.tagName === 'a') {
        const href = node.properties?.href;
        if (typeof href === 'string' && /^https?:\/\//.test(href)) {
          node.properties = {
            ...node.properties,
            target: '_blank',
            rel: ['noopener', 'noreferrer'],
          };
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

const text = (node: HastNode): string => node.value ?? (node.children ?? []).map(text).join('');

/** Collects the h2 headings' text and rehype-slug ids, so the timeline links to the real anchors. */
function rehypeCollectHeadings(into: { id: string; text: string }[]) {
  return () => (tree: HastNode) => {
    for (const node of tree.children ?? []) {
      if (node.tagName === 'h2' && typeof node.properties?.id === 'string')
        into.push({ id: node.properties.id, text: text(node).trim() });
    }
  };
}

const HEADING = /^h[1-6]$/;

/** Every heading element in document order. */
function headingNodes(tree: HastNode): HastNode[] {
  const out: HastNode[] = [];
  const visit = (node: HastNode) => {
    if (node.tagName && HEADING.test(node.tagName)) out.push(node);
    node.children?.forEach(visit);
  };
  visit(tree);
  return out;
}

/** Records every heading's id, in order (the English body). */
function rehypeHeadingIds(into: string[]) {
  return () => (tree: HastNode) => {
    for (const h of headingNodes(tree)) into.push(String(h.properties?.id ?? ''));
  };
}

/**
 * Gives the translation's headings the English body's ids, position by position, so the
 * timeline, the contents and every link into a phase (/my-roadmap) land on the same
 * anchors in both languages. Sets `result.ok` to false when the two bodies do not have
 * the same headings, and then changes nothing.
 */
function rehypeReuseIds(ids: string[], result: { ok: boolean }) {
  return () => (tree: HastNode) => {
    const nodes = headingNodes(tree);
    result.ok = nodes.length === ids.length;
    if (!result.ok) return;
    nodes.forEach((n, i) => {
      n.properties = { ...n.properties, id: ids[i]! };
    });
  };
}

/** The hash an Arabic file's `source` must match: the English body it translates. */
export function roadmapSourceHash(englishBody: string): string {
  return createHash('sha256')
    .update(englishBody.replace(/\r\n/g, '\n').trim())
    .digest('hex')
    .slice(0, 16);
}

/** Splits "Phase 0 — Foundations (Month 1-2)" into its three parts. */
function parseHeading(heading: string) {
  const m = heading.match(/^(Phase \d+|Specialization \d+)\s*—\s*(.+?)(?:\s*\(([^)]+)\))?$/);
  if (!m) return { label: heading, title: '', when: '' };
  return { label: m[1]!, title: m[2]!.trim(), when: m[3]?.trim() ?? '' };
}

const PHASE = /^(?:Phase|Specialization)\s+\d+/;

const str = (v: unknown) =>
  typeof v === 'string' ? v : v instanceof Date ? v.toISOString().slice(0, 10) : '';

/** The `ar:` block, or null when it is missing or incomplete (the page then stays English). */
function parseArabic(v: unknown): RoadmapArabic | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const ar = {
    title: str(o.title),
    tagline: str(o.tagline),
    level: str(o.level),
    duration: str(o.duration),
    commitment: str(o.commitment),
    audience: str(o.audience),
  };
  if (Object.values(ar).some((x) => !x)) return null;
  const phases: Record<string, string> = {};
  if (o.phases && typeof o.phases === 'object') {
    for (const [label, title] of Object.entries(o.phases as Record<string, unknown>))
      if (str(title)) phases[label] = str(title);
  }
  return { ...ar, phases };
}

interface Parsed extends Roadmap {
  order: number;
  ar: RoadmapArabic | null;
  /** The Arabic body, or null when there is no current translation with the same headings. */
  arHtml: string | null;
}

/** The full Arabic translation of a body, when it is current and matches its headings. */
function parseArabicBody(slug: string, englishBody: string, ids: string[]): string | null {
  const file = path.join(AR_DIR, `${slug}.md`);
  if (!fs.existsSync(file)) return null;
  const { data, content } = matter(fs.readFileSync(file, 'utf8'));
  if (str(data.source) !== roadmapSourceHash(englishBody)) return null;
  const result = { ok: false };
  const html = String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype)
      .use(rehypeSlug)
      .use(rehypeReuseIds(ids, result))
      .use(rehypeExternalLinks)
      .use(rehypeStringify)
      .processSync(content),
  );
  return result.ok ? html : null;
}

function parse(slug: string): Parsed {
  const { data, content } = matter(fs.readFileSync(path.join(DIR, `${slug}.md`), 'utf8'));
  const headings: { id: string; text: string }[] = [];
  const ids: string[] = [];
  const html = String(
    unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype)
      .use(rehypeSlug)
      .use(rehypeExternalLinks)
      .use(rehypeCollectHeadings(headings))
      .use(rehypeHeadingIds(ids))
      .use(rehypeStringify)
      .processSync(content),
  );
  const accent = str(data.accent);
  return {
    slug,
    title: str(data.title),
    tagline: str(data.tagline),
    accent: accent === 'amber' || accent === 'violet' ? accent : 'cyan',
    level: str(data.level),
    duration: str(data.duration),
    commitment: str(data.commitment),
    published: str(data.published),
    sourceUrl: str(data.sourceUrl),
    audience: str(data.audience),
    phases: headings
      .filter((h) => PHASE.test(h.text))
      .map((h) => ({ ...parseHeading(h.text), id: h.id })),
    resourceCount: (content.match(/^- \[/gm) ?? []).length,
    html,
    // The CMS order (`pnpm roadmaps:sync` numbers them from 1); a file without one sorts last.
    order: typeof data.order === 'number' ? data.order : Number.MAX_SAFE_INTEGER,
    ar: parseArabic(data.ar),
    arHtml: parseArabicBody(slug, content, ids),
  };
}

/** Parsed once per server process: the files only change with a new build. */
let cache: Parsed[] | null = null;

function all(): Parsed[] {
  if (!cache) {
    const slugs = fs.existsSync(DIR)
      ? fs
          .readdirSync(DIR)
          .filter((f) => f.endsWith('.md'))
          .map((f) => f.slice(0, -3))
      : [];
    cache = slugs.map(parse).sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  }
  return cache;
}

/** Every roadmap without its body (cards, menus, the sitemap), in the CMS order. */
export function getRoadmaps(): RoadmapMeta[] {
  return all().map(({ html: _html, order: _order, ar: _ar, arHtml: _arHtml, ...meta }) => meta);
}

export function getRoadmap(slug: string): Roadmap | null {
  const r = all().find((x) => x.slug === slug);
  if (!r) return null;
  const { order: _order, ar: _ar, arHtml: _arHtml, ...roadmap } = r;
  return roadmap;
}

/**
 * The body in the reader's language: the Arabic translation on the Arabic pages when there
 * is a current one, otherwise the English body (French, and Arabic while a translation is
 * missing or out of date).
 */
export function roadmapBody(
  slug: string,
  locale: Locale,
): { html: string; lang: 'en' | 'ar' } | null {
  const r = all().find((x) => x.slug === slug);
  if (!r) return null;
  if (locale === 'ar' && r.arHtml) return { html: r.arHtml, lang: 'ar' };
  return { html: r.html, lang: 'en' };
}

/** The Arabic overview of a roadmap, or null when its file has none. */
export function roadmapArabic(slug: string): RoadmapArabic | null {
  return all().find((r) => r.slug === slug)?.ar ?? null;
}

/** The original article on mlopsmena.com, in the reader's language (the canonical URL). */
export function websiteRoadmapUrl(slug: string, locale: Locale): string {
  return `${community.mainSite}${locale === 'ar' ? '/ar' : ''}/roadmaps/${slug}/`;
}

/**
 * The overview in the reader's language, as on the website: in Arabic the title,
 * tagline, level, duration, commitment, audience and phase names come from the file's
 * `ar:` block. Each phase's `when`, label and anchor stay English; the body comes from
 * roadmapBody.
 */
export function localizeRoadmap<T extends RoadmapMeta>(r: T, locale: Locale): T {
  const ar = locale === 'ar' ? roadmapArabic(r.slug) : null;
  if (!ar) return r;
  return {
    ...r,
    title: ar.title,
    tagline: ar.tagline,
    level: ar.level,
    duration: ar.duration,
    commitment: ar.commitment,
    audience: ar.audience,
    phases: r.phases.map((p) => ({ ...p, title: ar.phases[p.label] ?? p.title })),
  };
}

/** "Phase 2" / "Specialization 3" in the reader's language ("المرحلة 2" / "التخصّص 3"). */
export function phaseLabel(t: Translate, label: string): string {
  const m = /^(Phase|Specialization)\s+(\d+)$/.exec(label);
  if (!m) return label;
  return t(m[1] === 'Phase' ? 'roadmaps.phaseN' : 'roadmaps.specializationN', { n: m[2]! });
}
