import { describe, expect, it } from 'vitest';
import { whatToLearnNext, type NextCourseCandidate } from './whats-next';

const course = (slug: string, topics: string[], levels: NextCourseCandidate['levels'] = [], available = true): NextCourseCandidate => ({
  slug,
  titleEn: slug,
  titleAr: slug,
  topics,
  levels,
  available,
});

const catalog = [
  course('mlops-practitioner', ['mlops', 'docker'], ['MID']),
  course('kubernetes-for-ml', ['kubernetes', 'mlops'], ['MID', 'SENIOR']),
  course('llmops', ['llm', 'mlops'], ['SENIOR']),
  course('python-basics', ['python', 'mlops'], ['JUNIOR']),
  course('old-cohort', ['mlops'], ['SENIOR'], false),
  course('rag', ['llm'], ['MID']),
];
const paths = [{ slug: 'mlops-engineer', courseSlugs: ['python-basics', 'mlops-practitioner', 'llmops'] }];

describe('whatToLearnNext', () => {
  it('puts the next course in the path first, then shared topics at the same level or above', () => {
    const next = whatToLearnNext({ finished: 'mlops-practitioner', catalog, paths, taken: [] });
    expect(next.map((n) => [n.slug, n.reason])).toEqual([
      ['llmops', 'path'],
      ['kubernetes-for-ml', 'topic'],
    ]);
    expect(next[0]!.pathSlug).toBe('mlops-engineer');
  });

  it('skips courses already taken, closed ones and lower levels', () => {
    const next = whatToLearnNext({ finished: 'mlops-practitioner', catalog, paths, taken: ['llmops'] });
    expect(next.map((n) => n.slug)).toEqual(['kubernetes-for-ml']);
  });

  it('respects the limit and handles a course outside the catalog', () => {
    expect(whatToLearnNext({ finished: 'python-basics', catalog, paths, taken: [], limit: 1 }).map((n) => n.slug)).toEqual(['mlops-practitioner']);
    expect(whatToLearnNext({ finished: 'unknown', catalog, paths, taken: [] })).toEqual([]);
  });
});
