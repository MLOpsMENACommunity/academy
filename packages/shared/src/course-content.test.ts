import { describe, expect, it } from 'vitest';
import { groupByModule, outlineModuleSchema, outlineMoves } from './course-content';

const lesson = (module: number | null, durationMin = 10) => ({ module, durationMin });

describe('groupByModule', () => {
  it('stays flat when no lesson has a module', () => {
    expect(groupByModule([lesson(null), lesson(null)], 3)).toEqual([]);
    // A module past the end of the outline (e.g. after a module was removed) counts as none.
    expect(groupByModule([lesson(4)], 3)).toEqual([]);
  });
  it('groups lessons in order with their total minutes', () => {
    const g = groupByModule([lesson(null, 5), lesson(1), lesson(1, 20), lesson(2, 15), lesson(9, 7)], 2);
    expect(g.map((x) => [x.module, x.sessions.length, x.minutes])).toEqual([
      [null, 1, 5],
      [1, 2, 30],
      [2, 1, 15],
      [null, 1, 7],
    ]);
  });
  it('shows a module twice when lessons of another split it', () => {
    expect(groupByModule([lesson(1), lesson(2), lesson(1)], 2).map((x) => x.module)).toEqual([1, 2, 1]);
  });
});

describe('outlineMoves', () => {
  const m = (en: string, ar = en) => ({ titleEn: en, titleAr: ar });
  it('lists nothing when the outline keeps its order (renamed in one language included)', () => {
    expect(outlineMoves([m('A'), m('B')], [m('A'), m('B renamed', 'B'), m('C')]).size).toBe(0);
  });
  it('follows a module that moved or was removed', () => {
    expect([...outlineMoves([m('Intro'), m('Docker'), m('K8s')], [m('Docker'), m('K8s')])]).toEqual([
      [1, null],
      [2, 1],
      [3, 2],
    ]);
    expect([...outlineMoves([m('A'), m('B')], [m('B'), m('A')])]).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });
});

describe('outlineModuleSchema week', () => {
  const m = { titleEn: 'Intro', titleAr: 'مقدمة' };
  it('is optional and takes a study week from 1 to 52', () => {
    expect(outlineModuleSchema.safeParse(m).success).toBe(true);
    expect(outlineModuleSchema.parse({ ...m, week: 3 }).week).toBe(3);
    expect(outlineModuleSchema.safeParse({ ...m, week: 0 }).success).toBe(false);
    expect(outlineModuleSchema.safeParse({ ...m, week: 53 }).success).toBe(false);
    expect(outlineModuleSchema.safeParse({ ...m, week: 1.5 }).success).toBe(false);
  });
});
