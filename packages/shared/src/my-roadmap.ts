import type { AudienceLevel, WeeklyHours } from './enums';
import {
  PLACEMENT_DOMAINS,
  type PlacementDomain,
  type PlacementQuestionLevel,
  type PlacementResultLevel,
  type PlacementSubtopicScore,
  type SubtopicStatus,
} from './placement';

/**
 * My roadmap (FEATURES.md 6.1): a personal study plan built from the student's placement results.
 * Pure and rule-based, no AI: each subtopic and each level of a domain points at phases of the
 * academy's open-source roadmaps (free resources, /roadmaps), and each domain at academy courses.
 *
 *   1. Fix first: subtopics with a misconception, then gaps, then fair ones (strong ones are left out),
 *      each with the roadmap phases that cover it.
 *   2. Next level: the phases that take the student from their level to the next one.
 *   3. Courses: academy courses for the domain whose audience fits the level.
 *   4. Time: an estimate in weeks from the profile's weekly hours.
 *
 * Edit the maps below to change what is recommended; roadmap phases are named by their English
 * heading label ("Phase 6", "Specialization 3"), as in the roadmap files.
 */

/** A phase of an open-source roadmap: its slug and its English heading label. */
export interface RoadmapRef {
  roadmap: string;
  phase: string;
}

interface DomainResources {
  /** By subtopic, lower case (the bank's suggested subtopics; others get the level's phases). */
  subtopics: Record<string, RoadmapRef[]>;
  /** By result level: what to study to reach the next level (4: to keep growing as a senior). */
  next: Record<PlacementResultLevel, RoadmapRef[]>;
  /** Academy courses for this domain (shown when public and their audience fits the level). */
  courses: string[];
  /** Course topics that also count (Course.topics, lower case). */
  topics: string[];
}

const ref = (roadmap: string) => (phase: string): RoadmapRef => ({ roadmap, phase });
const B = ref('basic-mlops-engineer');
const S = ref('senior-mlops-engineer');
const D = ref('deep-learning-nlp-cv-genai');
const C = ref('classical-machine-learning');
const A = ref('ai-architecture-design-patterns');
const G = ref('gpu-utilization');
const V = ref('devops-to-mlops');

export const MY_ROADMAP_RESOURCES: Record<PlacementDomain, DomainResources> = {
  PYTHON: {
    subtopics: {
      'data structures': [C('Phase 0')],
      'functions and scope': [C('Phase 0')],
      oop: [C('Phase 0'), C('Phase 2')],
      'iterators and generators': [C('Phase 0')],
      'errors and testing': [B('Phase 1')],
      'packaging and environments': [B('Phase 0')],
      'numpy and pandas': [C('Phase 4')],
      concurrency: [B('Phase 1')],
    },
    next: { 0: [C('Phase 0'), B('Phase 0')], 1: [C('Phase 0'), C('Phase 2')], 2: [C('Phase 2'), B('Phase 1')], 3: [B('Phase 1'), S('Specialization 5')], 4: [S('Specialization 5')] },
    courses: [],
    topics: ['python'],
  },
  ML_FUNDAMENTALS: {
    subtopics: {
      'problem framing': [C('Phase 5')],
      'data splits and leakage': [C('Phase 6')],
      'bias and variance': [C('Phase 6')],
      metrics: [C('Phase 7')],
      'linear models': [C('Phase 6')],
      'trees and ensembles': [C('Phase 8')],
      'feature engineering': [C('Phase 4')],
      'model selection': [C('Phase 8')],
    },
    next: { 0: [C('Phase 3'), C('Phase 5')], 1: [C('Phase 6'), C('Phase 7')], 2: [C('Phase 8'), C('Phase 9'), C('Phase 10')], 3: [S('Specialization 6')], 4: [S('Specialization 6')] },
    courses: [],
    topics: ['machine-learning', 'ml'],
  },
  DEEP_LEARNING: {
    subtopics: {
      backpropagation: [D('Phase 2')],
      optimization: [D('Phase 3')],
      regularization: [D('Phase 3')],
      cnns: [D('Phase 4')],
      rnns: [D('Phase 5')],
      'training at scale': [G('Phase 1'), G('Phase 2')],
    },
    next: { 0: [D('Phase 1'), D('Phase 2')], 1: [D('Phase 2'), D('Phase 3')], 2: [D('Phase 4'), D('Phase 5')], 3: [G('Phase 1'), G('Phase 2')], 4: [S('Specialization 2')] },
    courses: [],
    topics: ['deep-learning'],
  },
  NLP_LLMS: {
    subtopics: {
      'text preprocessing and tokenization': [D('Phase 6')],
      embeddings: [D('Phase 6')],
      'transformers and attention': [D('Phase 7')],
      'pretrained models and fine-tuning': [D('Phase 8')],
      prompting: [D('Phase 10')],
      rag: [D('Phase 11'), A('Phase 4')],
      'llm evaluation': [S('Specialization 1')],
      'llm serving and cost': [S('Specialization 1'), G('Phase 3')],
    },
    next: { 0: [D('Phase 6')], 1: [D('Phase 7'), D('Phase 8')], 2: [D('Phase 10'), D('Phase 11')], 3: [A('Phase 2'), A('Phase 4'), S('Specialization 1')], 4: [A('Phase 6'), S('Specialization 2')] },
    courses: ['llmops', 'llmops-program', 'ai-architecture-design', 'forward-deployed-engineer'],
    topics: ['llmops', 'llm', 'llms', 'rag', 'nlp', 'genai'],
  },
  MLOPS: {
    subtopics: {
      'ml lifecycle': [B('Phase 2')],
      'experiment tracking': [B('Phase 2')],
      'data and model versioning': [B('Phase 2')],
      'pipelines and orchestration': [B('Phase 2')],
      containers: [B('Phase 1')],
      'ci/cd for ml': [B('Phase 2')],
      'model serving': [B('Phase 2')],
      'monitoring and drift': [B('Phase 4'), S('Specialization 4')],
    },
    next: { 0: [B('Phase 0'), B('Phase 1')], 1: [B('Phase 1'), B('Phase 2')], 2: [B('Phase 2'), B('Phase 3'), B('Phase 4')], 3: [S('Specialization 4'), S('Specialization 6')], 4: [S('Specialization 6'), S('Specialization 5')] },
    courses: ['mlops-practitioner', 'llmops', 'llmops-program'],
    topics: ['mlops', 'docker', 'ci-cd', 'model-serving', 'observability'],
  },
  KUBERNETES: {
    subtopics: {
      'pods and deployments': [S('Specialization 3')],
      'services and networking': [S('Specialization 3')],
      'config and secrets': [S('Specialization 3')],
      storage: [S('Specialization 3')],
      scaling: [S('Specialization 3')],
      troubleshooting: [S('Specialization 3')],
      'ml on kubernetes': [V('Phase 3'), S('Specialization 3')],
    },
    next: { 0: [V('Phase 3'), S('Specialization 3')], 1: [V('Phase 3'), S('Specialization 3')], 2: [S('Specialization 3')], 3: [S('Specialization 3'), S('Specialization 6')], 4: [S('Specialization 6')] },
    courses: ['kubernetes'],
    topics: ['kubernetes', 'k8s'],
  },
};

/** Weekly study hours by the profile's answer (the middle of each range); unknown: 3.5. */
export const WEEKLY_HOURS_VALUE: Record<WeeklyHours, number> = { H_LT_2: 1.5, H_2_5: 3.5, H_5_10: 7.5, H_10_PLUS: 12 };
export const MY_ROADMAP_DEFAULT_HOURS = 3.5;
/** Estimated hours: a subtopic to fix (misconception or gap), a fair one, a next-level phase. */
export const MY_ROADMAP_HOURS = { fix: 4, review: 2, phase: 8 } as const;

/** The course audience a result level should look for (the level the student is growing into). */
export function audienceFor(level: PlacementResultLevel): AudienceLevel[] {
  return level <= 1 ? ['JUNIOR'] : level === 2 ? ['MID'] : level === 3 ? ['SENIOR'] : ['SENIOR', 'LEAD'];
}

/** The little of a course the roadmap needs (CourseSummaryDto fits). */
export interface RoadmapCourse {
  slug: string;
  levels: readonly AudienceLevel[];
  topics: readonly string[];
}

/** One domain's latest placement result (GET /placement/roadmap). */
export interface PlacementDomainResult {
  domain: PlacementDomain;
  attemptId: string;
  level: PlacementResultLevel;
  subtopics: PlacementSubtopicScore[];
  finishedAt: string;
}

export interface MyRoadmapDto {
  results: PlacementDomainResult[];
  weeklyHours: WeeklyHours | null;
  /** Domains students can take now (enough questions in the bank). */
  ready: PlacementDomain[];
}

export interface MyRoadmapFocus {
  subtopic: string;
  status: SubtopicStatus;
  refs: RoadmapRef[];
}

export interface MyRoadmapDomain {
  domain: PlacementDomain;
  attemptId: string;
  level: PlacementResultLevel;
  /** The level to reach next; null at senior. */
  target: PlacementQuestionLevel | null;
  focus: MyRoadmapFocus[];
  /** Next-level phases not already listed under focus. */
  next: RoadmapRef[];
  /** Course slugs, in the order of `courses`. */
  courses: string[];
  hours: number;
  weeks: number;
}

export interface MyRoadmap {
  domains: MyRoadmapDomain[];
  /** Domains without a result yet that can be taken now (take the test). */
  untested: PlacementDomain[];
  hoursPerWeek: number;
}

const sameRef = (a: RoadmapRef, b: RoadmapRef) => a.roadmap === b.roadmap && a.phase === b.phase;
const uniqRefs = (refs: RoadmapRef[]) => refs.filter((r, i) => refs.findIndex((x) => sameRef(x, r)) === i);

/** Courses for a domain at a level: the domain's own and topic matches, public only, audience fits. */
export function roadmapCourses(domain: PlacementDomain, level: PlacementResultLevel, courses: readonly RoadmapCourse[]): string[] {
  const res = MY_ROADMAP_RESOURCES[domain];
  const want = audienceFor(level);
  const fits = (c: RoadmapCourse) => c.levels.length === 0 || c.levels.some((l) => want.includes(l));
  const named = res.courses.flatMap((slug) => courses.filter((c) => c.slug === slug));
  const tagged = courses.filter((c) => !res.courses.includes(c.slug) && c.topics.some((t) => res.topics.includes(t.toLowerCase())));
  return [...named, ...tagged].filter(fits).map((c) => c.slug);
}

/** The whole personal roadmap, domains in PLACEMENT_DOMAINS order (foundations first). */
export function buildMyRoadmap(data: MyRoadmapDto, courses: readonly RoadmapCourse[]): MyRoadmap {
  const hoursPerWeek = data.weeklyHours ? WEEKLY_HOURS_VALUE[data.weeklyHours] : MY_ROADMAP_DEFAULT_HOURS;
  const domains: MyRoadmapDomain[] = [];
  for (const domain of PLACEMENT_DOMAINS) {
    const r = data.results.find((x) => x.domain === domain);
    if (!r) continue;
    const res = MY_ROADMAP_RESOURCES[domain];
    const levelNext = res.next[r.level] ?? [];
    const focus = r.subtopics
      .filter((s) => s.status !== 'STRONG')
      .map((s) => ({ subtopic: s.subtopic, status: s.status, refs: res.subtopics[s.subtopic.toLowerCase()] ?? levelNext.slice(0, 1) }));
    const focused = uniqRefs(focus.flatMap((f) => f.refs));
    const next = uniqRefs(levelNext).filter((n) => !focused.some((f) => sameRef(f, n)));
    const hours =
      focus.reduce((h, f) => h + (f.status === 'OK' ? MY_ROADMAP_HOURS.review : MY_ROADMAP_HOURS.fix), 0) + next.length * MY_ROADMAP_HOURS.phase;
    domains.push({
      domain,
      attemptId: r.attemptId,
      level: r.level,
      target: r.level >= 4 ? null : ((r.level + 1) as PlacementQuestionLevel),
      focus,
      next,
      courses: roadmapCourses(domain, r.level, courses),
      hours,
      weeks: Math.max(1, Math.ceil(hours / hoursPerWeek)),
    });
  }
  const untested = PLACEMENT_DOMAINS.filter((d) => data.ready.includes(d) && !data.results.some((r) => r.domain === d));
  return { domains, untested, hoursPerWeek };
}

/** Every roadmap phase the maps point at (the web app checks each still exists). */
export function allRoadmapRefs(): RoadmapRef[] {
  return uniqRefs(
    Object.values(MY_ROADMAP_RESOURCES).flatMap((r) => [...Object.values(r.subtopics).flat(), ...Object.values(r.next).flat()]),
  );
}
