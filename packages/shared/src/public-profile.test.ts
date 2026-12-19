import { describe, expect, it } from 'vitest';
import { parseSkillList, speakerSkillsSchema } from './admin';
import { handleSchema, publicProfileUpdateSchema, publicSkills, skillLevelShort, suggestHandle } from './public-profile';

describe('handleSchema', () => {
  it('keeps simple lower-case handles', () => {
    expect(handleSchema.parse('  Aya-Nasser ')).toBe('aya-nasser');
    expect(handleSchema.parse('omar2026')).toBe('omar2026');
  });
  it('refuses bad shapes and reserved words', () => {
    for (const h of ['ab', 'a--b', '-aya', 'aya-', 'aya_n', 'آية', 'admin', 'mlops-mena', 'x'.repeat(31)]) {
      expect(handleSchema.safeParse(h).success, h).toBe(false);
    }
  });
});

describe('suggestHandle', () => {
  it('turns a Latin name into a handle', () => {
    expect(suggestHandle('Aya Nasser')).toBe('aya-nasser');
    expect(suggestHandle('  José  Ñúñez ')).toBe('jose-nunez');
  });
  it('gives nothing for names it cannot use', () => {
    expect(suggestHandle('آية ناصر')).toBe('');
    expect(suggestHandle('Al')).toBe('');
    expect(suggestHandle(null)).toBe('');
    expect(suggestHandle('Admin')).toBe('');
  });
});

describe('publicProfileUpdateSchema', () => {
  it('fills defaults and limits text', () => {
    const p = publicProfileUpdateSchema.parse({ enabled: true, handle: 'aya' });
    expect(p).toMatchObject({ headline: '', bio: '', showLinks: true, showCertificates: true, showBadges: true, showPoints: true });
    expect(publicProfileUpdateSchema.safeParse({ enabled: true, handle: 'aya', bio: 'x'.repeat(601) }).success).toBe(false);
  });
});

describe('profile skills', () => {
  it('names a level in short, in each language', () => {
    expect(skillLevelShort(3, 'en')).toBe('Working');
    expect(skillLevelShort(3, 'ar')).toBe('عملي');
    expect(skillLevelShort(9, 'fr')).toBe(skillLevelShort(5, 'fr'));
  });

  it('lists rated skills strongest first and keeps ties in order', () => {
    const rows = [
      { skill: 'SQL', level: 3 },
      { skill: 'PYTHON', level: 5 },
      { skill: 'GIT', level: 0 },
      { skill: 'DOCKER', level: 3 },
    ];
    expect(publicSkills(rows).map((r) => r.skill)).toEqual(['PYTHON', 'SQL', 'DOCKER']);
  });

  it('keeps skills hidden until the student turns them on', () => {
    const base = { enabled: true, handle: 'aya-nasser' };
    expect(publicProfileUpdateSchema.parse(base).showSkills).toBe(false);
    expect(publicProfileUpdateSchema.parse({ ...base, showSkills: true }).showSkills).toBe(true);
  });

  it('cleans a speaker skill list', () => {
    expect(speakerSkillsSchema.parse([' Kubernetes ', 'kubernetes', '', 'MLflow'])).toEqual([
      'Kubernetes',
      'MLflow',
    ]);
    expect(
      speakerSkillsSchema.safeParse(Array.from({ length: 16 }, (_, i) => `s${i}`)).success,
    ).toBe(false);
    expect(parseSkillList('Kubernetes, MLflow\nLLMOps،Python')).toEqual([
      'Kubernetes',
      'MLflow',
      'LLMOps',
      'Python',
    ]);
  });
});
