import { describe, expect, it } from 'vitest';
import {
  eventCertificateLine,
  eventCompletionEligible,
  eventProjectGradeSchema,
  eventProjectOpen,
  eventProjectSubmitSchema,
  issueEventCertificatesSchema,
  parseEventRubric,
  rubricMaxScore,
  validateRubricScores,
} from './event-certificates';

const rubric = parseEventRubric([
  { key: 'rag', en: 'Retrieval works', ar: 'الاسترجاع يعمل', points: 40 },
  { key: 'demo', en: 'Demo', ar: 'عرض', points: 30, descriptionEn: 'A bot or a chatbot' },
  { key: 'baseline', en: 'No-LLM baseline', ar: 'بدون نموذج', points: 30 },
]);

describe('parseEventRubric', () => {
  it('keeps well-formed criteria and drops the rest', () => {
    expect(rubric.map((c) => c.key)).toEqual(['rag', 'demo', 'baseline']);
    expect(rubricMaxScore(rubric)).toBe(100);
    expect(parseEventRubric([{ key: 'a', points: -1 }, { key: '', points: 3 }, { key: 'b', points: 2.5 }, null, 'x', { key: 'c', points: 5 }, { key: 'c', points: 6 }])).toEqual([
      { key: 'c', en: 'c', ar: 'c', points: 5, descriptionEn: '', descriptionAr: '' },
    ]);
    expect(parseEventRubric({})).toEqual([]);
  });
});

describe('validateRubricScores', () => {
  it('accepts 0..points per criterion and totals them', () => {
    expect(validateRubricScores(rubric, { rag: 40, demo: 0, baseline: 12 }, true)).toEqual({ ok: true, scores: { rag: 40, demo: 0, baseline: 12 }, total: 52 });
  });
  it('refuses points above the criterion, negative, fractional or unknown criteria', () => {
    const r = validateRubricScores(rubric, { rag: 41, demo: -1, baseline: 1.5, other: 3 }, false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.map((e) => e.key).sort()).toEqual(['baseline', 'demo', 'other', 'rag']);
  });
  it('grading needs every criterion; asking for changes does not', () => {
    expect(validateRubricScores(rubric, { rag: 10 }, true).ok).toBe(false);
    expect(validateRubricScores(rubric, { rag: 10, demo: null }, false)).toEqual({ ok: true, scores: { rag: 10 }, total: 10 });
  });
});

describe('eventCompletionEligible', () => {
  it('needs a graded project at or above the pass score', () => {
    expect(eventCompletionEligible({ status: 'GRADED', score: 70 }, 70)).toBe(true);
    expect(eventCompletionEligible({ status: 'GRADED', score: 69 }, 70)).toBe(false);
    expect(eventCompletionEligible({ status: 'SUBMITTED', score: 100 }, 70)).toBe(false);
    expect(eventCompletionEligible({ status: 'CHANGES_REQUESTED', score: 100 }, null)).toBe(false);
    expect(eventCompletionEligible(null, null)).toBe(false);
  });
  it('with no pass score, any graded project passes', () => {
    expect(eventCompletionEligible({ status: 'GRADED', score: 0 }, null)).toBe(true);
    expect(eventCompletionEligible({ status: 'GRADED', score: null }, undefined)).toBe(true);
  });
});

describe('eventProjectOpen', () => {
  const deadline = new Date('2026-12-20T21:59:00Z');
  it('is open until the deadline, closed after, and reopened by a request for changes', () => {
    expect(eventProjectOpen(null, deadline, new Date('2026-12-20T00:00:00Z'))).toBe(true);
    expect(eventProjectOpen(null, deadline, new Date('2026-12-21T00:00:00Z'))).toBe(false);
    expect(eventProjectOpen({ status: 'SUBMITTED' }, deadline, new Date('2026-12-21T00:00:00Z'))).toBe(false);
    expect(eventProjectOpen({ status: 'CHANGES_REQUESTED' }, deadline, new Date('2026-12-30T00:00:00Z'))).toBe(true);
    expect(eventProjectOpen(null, null)).toBe(true);
  });
  it('never after grading', () => {
    expect(eventProjectOpen({ status: 'GRADED' }, null)).toBe(false);
  });
});

describe('eventCertificateLine', () => {
  const gdg = { kind: 'WORKSHOP' as const, mode: 'OFFLINE' as const, partnerName: 'GDG Assiut', startsAt: '2026-12-10T08:00:00Z', venueEn: 'Badr University in Assiut', city: 'Assiut' };
  it('builds the attendance line from the event', () => {
    expect(eventCertificateLine('ATTENDANCE', gdg)).toBe('For attending the GDG Assiut hands-on workshop, 10 December 2026, Badr University in Assiut.');
  });
  it('says the project was completed, and lists tracks', () => {
    expect(eventCertificateLine('COMPLETION', gdg, ['MLOps', 'LLMOps'])).toBe(
      'For completing the final project of the GDG Assiut hands-on workshop, 10 December 2026, Badr University in Assiut (tracks: MLOps and LLMOps).',
    );
  });
  it('online events and events without a partner or kind', () => {
    expect(eventCertificateLine('ATTENDANCE', { ...gdg, mode: 'ONLINE', partnerName: '', kind: null })).toBe('For attending the event, 10 December 2026, online.');
    expect(eventCertificateLine('ATTENDANCE', { ...gdg, venueEn: 'Hall A', city: 'Cairo' }, ['Data'])).toBe('For attending the GDG Assiut hands-on workshop, 10 December 2026, Hall A, Cairo (track: Data).');
  });
});

describe('input schemas', () => {
  it('submission: the repository is required and every link is http(s)', () => {
    expect(eventProjectSubmitSchema.safeParse({ repoUrl: 'https://github.com/a/b' }).success).toBe(true);
    expect(eventProjectSubmitSchema.parse({ repoUrl: 'https://github.com/a/b', demoUrl: '', extraUrl: 'https://t.me/bot' })).toEqual({
      repoUrl: 'https://github.com/a/b',
      demoUrl: null,
      extraUrl: 'https://t.me/bot',
      notes: '',
    });
    expect(eventProjectSubmitSchema.safeParse({ repoUrl: '' }).success).toBe(false);
    expect(eventProjectSubmitSchema.safeParse({ repoUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(eventProjectSubmitSchema.safeParse({ repoUrl: 'https://github.com/a/b', demoUrl: 'ftp://x.y/z' }).success).toBe(false);
  });
  it('grade: asking for changes needs feedback', () => {
    expect(eventProjectGradeSchema.safeParse({ status: 'CHANGES_REQUESTED', feedback: '' }).success).toBe(false);
    expect(eventProjectGradeSchema.safeParse({ status: 'GRADED', rubricScores: { rag: 3 } }).success).toBe(true);
  });
  it('issue: all, or at least one attendee', () => {
    expect(issueEventCertificatesSchema.safeParse({ kind: 'ATTENDANCE' }).success).toBe(false);
    expect(issueEventCertificatesSchema.safeParse({ kind: 'ATTENDANCE', all: true }).success).toBe(true);
    expect(issueEventCertificatesSchema.safeParse({ kind: 'COMPLETION', attendanceIds: ['a'] }).success).toBe(true);
  });
});
