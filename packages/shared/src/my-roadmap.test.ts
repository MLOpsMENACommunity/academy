import { describe, expect, it } from 'vitest';
import { audienceFor, buildMyRoadmap, roadmapCourses, type RoadmapCourse } from './my-roadmap';

const courses: RoadmapCourse[] = [
  { slug: 'mlops-practitioner', levels: ['JUNIOR', 'MID'], topics: ['mlops', 'docker'] },
  { slug: 'llmops-program', levels: ['MID', 'SENIOR'], topics: [] },
  { slug: 'kubernetes', levels: ['JUNIOR', 'MID'], topics: [] },
  { slug: 'python-basics', levels: [], topics: ['Python'] },
];

describe('my roadmap', () => {
  it('looks for courses one level up', () => {
    expect(audienceFor(0)).toEqual(['JUNIOR']);
    expect(audienceFor(2)).toEqual(['MID']);
    expect(audienceFor(4)).toEqual(['SENIOR', 'LEAD']);
  });

  it('picks the domain’s courses and topic matches whose audience fits', () => {
    expect(roadmapCourses('MLOPS', 1, courses)).toEqual(['mlops-practitioner']);
    expect(roadmapCourses('MLOPS', 2, courses)).toEqual(['mlops-practitioner', 'llmops-program']);
    expect(roadmapCourses('MLOPS', 3, courses)).toEqual(['llmops-program']);
    // Unknown slugs (not public) drop out; topics match regardless of case; no levels = everyone.
    expect(roadmapCourses('PYTHON', 3, courses)).toEqual(['python-basics']);
    expect(roadmapCourses('DEEP_LEARNING', 1, courses)).toEqual([]);
  });

  it('builds focus, next-level phases and an estimate per tested domain', () => {
    const r = buildMyRoadmap(
      {
        weeklyHours: 'H_5_10',
        ready: ['MLOPS', 'NLP_LLMS', 'KUBERNETES'],
        results: [
          {
            domain: 'MLOPS',
            attemptId: 'a1',
            level: 1,
            finishedAt: '2026-12-14T10:00:00Z',
            subtopics: [
              { subtopic: 'Monitoring and drift', asked: 2, right: 1, sureWrong: 1, status: 'MISCONCEPTION' },
              { subtopic: 'Containers', asked: 2, right: 0, sureWrong: 0, status: 'GAP' },
              { subtopic: 'Experiment tracking', asked: 2, right: 2, sureWrong: 0, status: 'STRONG' },
              { subtopic: 'Something new', asked: 2, right: 1, sureWrong: 0, status: 'OK' },
            ],
          },
        ],
      },
      courses,
    );
    expect(r.hoursPerWeek).toBe(7.5);
    // Only domains that can be taken now.
    expect(r.untested).toEqual(['NLP_LLMS', 'KUBERNETES']);
    const d = r.domains[0]!;
    expect(d.target).toBe(2);
    // Strong subtopics are left out; an unknown one gets the level's first phase.
    expect(d.focus.map((f) => f.subtopic)).toEqual(['Monitoring and drift', 'Containers', 'Something new']);
    expect(d.focus[1]!.refs).toEqual([{ roadmap: 'basic-mlops-engineer', phase: 'Phase 1' }]);
    expect(d.focus[2]!.refs).toEqual([{ roadmap: 'basic-mlops-engineer', phase: 'Phase 1' }]);
    // Next level: Phase 1 is already in focus, so only Phase 2 is left.
    expect(d.next).toEqual([{ roadmap: 'basic-mlops-engineer', phase: 'Phase 2' }]);
    expect(d.hours).toBe(4 + 4 + 2 + 8);
    expect(d.weeks).toBe(3);
    expect(d.courses).toEqual(['mlops-practitioner']);
  });

  it('has no target above senior and defaults to 3.5 hours a week', () => {
    const r = buildMyRoadmap({ weeklyHours: null, ready: [], results: [{ domain: 'KUBERNETES', attemptId: 'a', level: 4, finishedAt: '', subtopics: [] }] }, []);
    expect(r.hoursPerWeek).toBe(3.5);
    expect(r.domains[0]).toMatchObject({ target: null, focus: [], next: [{ roadmap: 'senior-mlops-engineer', phase: 'Specialization 6' }], weeks: 3 });
  });
});
