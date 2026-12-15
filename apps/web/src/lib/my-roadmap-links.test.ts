import { allRoadmapRefs } from '@academy/shared';
import { describe, expect, it, vi } from 'vitest';
import { createTranslator } from '@/i18n/translator';
import { phaseKey, phaseLinks } from './my-roadmap-links';

vi.mock('server-only', () => ({}));

describe('personal roadmap links', () => {
  it('every phase the roadmap rules point at exists in the roadmap files', () => {
    const links = phaseLinks('en', createTranslator('en'));
    const missing = allRoadmapRefs().filter((r) => !links[phaseKey(r.roadmap, r.phase)]);
    expect(missing).toEqual([]);
  });

  it('links to the phase heading in the reader’s language', () => {
    const ar = phaseLinks('ar', createTranslator('ar'))[phaseKey('deep-learning-nlp-cv-genai', 'Phase 11')]!;
    expect(ar.href).toMatch(/^\/ar\/roadmaps\/deep-learning-nlp-cv-genai#phase-11/);
    expect(ar.title).toContain('المرحلة 11');
  });
});
