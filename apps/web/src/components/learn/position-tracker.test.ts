import { describe, expect, it } from 'vitest';
import { createPositionTracker } from './position-tracker';

function setup() {
  let clock = 0;
  const saves: { body: unknown; keepalive: boolean }[] = [];
  const tracker = createPositionTracker((body, { keepalive }) => saves.push({ body, keepalive }), () => clock);
  return { tracker, saves, tick: (ms: number) => (clock += ms) };
}

describe('createPositionTracker', () => {
  it('saves nothing before the video has played in this visit', () => {
    const { tracker, saves } = setup();
    tracker.update({ currentTime: 0, duration: 600, playerState: -1 });
    tracker.update({ playerState: 5 });
    tracker.flush(true);
    expect(saves).toEqual([]);
  });

  it('saves at most every 15 s while playing', () => {
    const { tracker, saves, tick } = setup();
    tracker.update({ currentTime: 100, duration: 600, playerState: 1 });
    for (let i = 1; i <= 14; i++) {
      tick(1000);
      tracker.update({ currentTime: 100 + i });
    }
    expect(saves).toEqual([]);
    tick(1000);
    tracker.update({ currentTime: 115.6 });
    expect(saves).toEqual([{ body: { positionSec: 115, durationSec: 600 }, keepalive: false }]);
    tick(5000);
    tracker.update({ currentTime: 120 });
    expect(saves).toHaveLength(1);
  });

  it('saves on pause and at the end (the end as the full length)', () => {
    const { tracker, saves, tick } = setup();
    tracker.update({ currentTime: 10, duration: 300.4, playerState: 1 });
    tick(2000);
    tracker.update({ currentTime: 12 });
    tracker.update({ playerState: 2 });
    tracker.update({ playerState: 2 });
    tracker.update({ playerState: 1 });
    tracker.update({ currentTime: 299, playerState: 0 });
    expect(saves.map((s) => s.body)).toEqual([
      { positionSec: 12, durationSec: 300 },
      { positionSec: 300, durationSec: 300 },
    ]);
  });

  it('flushes with keepalive when the page goes, without repeating an unchanged second', () => {
    const { tracker, saves } = setup();
    tracker.update({ currentTime: 50.2, playerState: 1 });
    tracker.flush(true);
    tracker.flush(true);
    expect(saves).toEqual([{ body: { positionSec: 50 }, keepalive: true }]);
  });

  it('leaves out a length the API would refuse', () => {
    const { tracker, saves } = setup();
    tracker.update({ currentTime: 50, duration: 0.2, playerState: 1 });
    tracker.flush();
    expect(saves[0]!.body).toEqual({ positionSec: 50 });
  });
});

describe('createPositionTracker with trackWatched', () => {
  function watching() {
    let clock = 0;
    const saves: unknown[] = [];
    const tracker = createPositionTracker((body) => saves.push(body), () => clock, 15_000, true);
    return { tracker, saves, tick: (ms: number) => (clock += ms) };
  }

  it('sends the stretches played since the last save', () => {
    const { tracker, saves, tick } = watching();
    tracker.update({ currentTime: 0, duration: 600, playerState: 1 });
    for (let i = 1; i <= 15; i++) {
      tick(1000);
      tracker.update({ currentTime: i });
    }
    expect(saves).toEqual([{ positionSec: 15, durationSec: 600, watched: [[0, 15]] }]);
    expect(tracker.furthest()).toBe(15);
    tick(1000);
    tracker.update({ currentTime: 16 });
    tracker.update({ playerState: 2 });
    expect(saves[1]).toEqual({ positionSec: 16, durationSec: 600, watched: [[15, 16]] });
  });

  it('never counts a seek, and counts 2x playback', () => {
    const { tracker, saves, tick } = watching();
    tracker.update({ currentTime: 0, duration: 600, playerState: 1 });
    tick(1000);
    tracker.update({ currentTime: 2 }); // 2x
    tick(1000);
    tracker.update({ currentTime: 300 }); // a seek
    tick(1000);
    tracker.update({ currentTime: 301 });
    expect(tracker.furthest()).toBe(301);
    tracker.update({ playerState: 2 });
    expect(saves).toEqual([{ positionSec: 301, durationSec: 600, watched: [[0, 2], [300, 301]] }]);
  });

  it('counts nothing while paused, and saves a pause with stretches even at the same second', () => {
    const { tracker, saves, tick } = watching();
    tracker.update({ currentTime: 10, duration: 600, playerState: 1 });
    tick(1000);
    tracker.update({ currentTime: 11 });
    tracker.update({ playerState: 2 });
    tick(60_000);
    tracker.update({ currentTime: 40 });
    tracker.update({ playerState: 1 });
    tick(1000);
    tracker.update({ currentTime: 41 });
    tracker.flush();
    expect(saves).toEqual([
      { positionSec: 11, durationSec: 600, watched: [[10, 11]] },
      // Playing again after more than 15 s: the usual save, with nothing watched in between.
      { positionSec: 40, durationSec: 600 },
      { positionSec: 41, durationSec: 600, watched: [[40, 41]] },
    ]);
  });
});
