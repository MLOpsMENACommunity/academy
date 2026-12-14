import { describe, expect, it } from 'vitest';
import { groupByModule } from './course-content';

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
