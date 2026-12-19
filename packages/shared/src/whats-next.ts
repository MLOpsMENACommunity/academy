import { AUDIENCE_LEVELS, type AudienceLevel } from './enums';

/**
 * "What to learn next" (FEATURES.md 7.2): after a course certificate, up to three academy courses
 * to take next. Pure and rule-based, no AI:
 *
 *   1. The next course after the finished one in each learning path that holds it (path order).
 *   2. Courses that share a topic with the finished one, at the same level or above (most shared
 *      topics first, then the closest level).
 *
 * Courses the student already applied to, is enrolled in or finished are left out, and so are past
 * cohorts and courses that are closed. The student's personal roadmap (/my-roadmap) is always offered too.
 */

export const WHATS_NEXT_LIMIT = 3;

export interface NextCourseCandidate {
  slug: string;
  titleEn: string;
  titleAr: string;
  topics: string[];
  /** Empty: every level. */
  levels: AudienceLevel[];
  /** Open for applications or announced (not closed, not a past cohort). */
  available: boolean;
}

export interface NextCourseSuggestion {
  slug: string;
  titleEn: string;
  titleAr: string;
  reason: 'path' | 'topic';
  /** The learning path it follows on (reason "path"). */
  pathSlug: string | null;
}

/** The lowest level a course is for (0 Junior … 3 Lead); every-level courses count as Junior. */
function minLevel(levels: AudienceLevel[]): number {
  if (!levels.length) return 0;
  return Math.min(...levels.map((l) => AUDIENCE_LEVELS.indexOf(l)));
}

export function whatToLearnNext(input: {
  finished: string;
  catalog: NextCourseCandidate[];
  /** Learning paths as ordered lists of course slugs. */
  paths: { slug: string; courseSlugs: string[] }[];
  /** Slugs the student already applied to, is enrolled in or finished. */
  taken: Iterable<string>;
  limit?: number;
}): NextCourseSuggestion[] {
  const limit = input.limit ?? WHATS_NEXT_LIMIT;
  const taken = new Set(input.taken);
  taken.add(input.finished);
  const bySlug = new Map(input.catalog.map((c) => [c.slug, c]));
  const usable = (slug: string) => {
    const c = bySlug.get(slug);
    return c && c.available && !taken.has(slug) ? c : null;
  };
  const out: NextCourseSuggestion[] = [];
  const add = (c: NextCourseCandidate, reason: NextCourseSuggestion['reason'], pathSlug: string | null) => {
    if (out.length >= limit || out.some((o) => o.slug === c.slug)) return;
    out.push({ slug: c.slug, titleEn: c.titleEn, titleAr: c.titleAr, reason, pathSlug });
  };

  for (const path of input.paths) {
    const at = path.courseSlugs.indexOf(input.finished);
    if (at < 0) continue;
    const next = path.courseSlugs.slice(at + 1).map(usable).find(Boolean);
    if (next) add(next, 'path', path.slug);
  }

  const done = bySlug.get(input.finished);
  if (done) {
    const topics = new Set(done.topics.map((t) => t.toLowerCase()));
    const level = minLevel(done.levels);
    input.catalog
      .filter((c) => usable(c.slug))
      .map((c) => ({ c, shared: c.topics.filter((t) => topics.has(t.toLowerCase())).length, step: minLevel(c.levels) - level }))
      .filter((x) => x.shared > 0 && x.step >= 0)
      .sort((a, b) => b.shared - a.shared || a.step - b.step || a.c.slug.localeCompare(b.c.slug))
      .forEach((x) => add(x.c, 'topic', null));
  }
  return out;
}
