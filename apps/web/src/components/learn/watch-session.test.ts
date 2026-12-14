import { afterEach, describe, expect, it, vi } from 'vitest';
import { videoInfo } from './use-video-player';
import { createWatchSession, type WatchHandlers } from './watch-session';
import { PLAYER_STATE } from './youtube-messages';

function setup(handlers: WatchHandlers) {
  const calls: string[] = [];
  const session = createWatchSession(
    {
      play: () => calls.push('play'),
      pause: () => calls.push('pause'),
      seek: (sec) => calls.push(`seek ${sec}`),
      setRate: (rate) => calls.push(`rate ${rate}`),
      exitFullscreen: () => calls.push('exitFullscreen'),
    },
    () => handlers,
  );
  return { session, calls };
}

const PLAYING = PLAYER_STATE.PLAYING;

describe('createWatchSession', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends a seek past what was watched back, and opens no question because of it', () => {
    const onReach = vi.fn();
    const onSkipBlocked = vi.fn();
    const { session, calls } = setup({
      guard: { maxReachedSec: 5, onAway: vi.fn(), onSkipBlocked },
      checkpoints: { pending: [{ id: 'q1', atSec: 10 }], open: null, onReach },
    });
    session.onInfo({ currentTime: 3, playerState: PLAYING });
    session.onInfo({ currentTime: 80, playerState: PLAYING });
    expect(calls).toEqual(['seek 5']);
    expect(onSkipBlocked).toHaveBeenCalledOnce();
    expect(onReach).not.toHaveBeenCalled();
  });

  it('caps the speed at 2x', () => {
    const { session, calls } = setup({ guard: { maxReachedSec: 0, onAway: vi.fn(), onSkipBlocked: vi.fn() } });
    session.onInfo({ currentTime: 1, playerState: PLAYING, playbackRate: 4 });
    expect(calls).toEqual(['rate 2']);
  });

  it('pauses at a due question and keeps it paused while it is open', () => {
    const handlers: WatchHandlers = {
      guard: { maxReachedSec: 100, onAway: vi.fn(), onSkipBlocked: vi.fn() },
      checkpoints: { pending: [{ id: 'q1', atSec: 10 }], open: null, onReach: vi.fn() },
    };
    const { session, calls } = setup(handlers);
    session.onInfo({ currentTime: 10.2, playerState: PLAYING });
    expect(calls).toEqual(['pause', 'exitFullscreen']);
    expect(handlers.checkpoints!.onReach).toHaveBeenCalledWith('q1');
    handlers.checkpoints = { ...handlers.checkpoints!, open: 'q1' };
    session.onInfo({ currentTime: 10.3, playerState: PLAYING });
    expect(calls).toEqual(['pause', 'exitFullscreen', 'pause']);
  });

  it('a rewatch blocks skipping ahead of the part being rewatched', () => {
    const onSkipBlocked = vi.fn();
    const handlers: WatchHandlers = {
      guard: { maxReachedSec: 60, onAway: vi.fn(), onSkipBlocked },
      checkpoints: { pending: [{ id: 'q1', atSec: 45 }], open: null, onReach: vi.fn() },
    };
    const { session, calls } = setup(handlers);
    session.controls.rewatch(20);
    expect(calls).toEqual(['seek 20', 'play']);
    session.onInfo({ currentTime: 20, playerState: PLAYING });
    session.onInfo({ currentTime: 50, playerState: PLAYING });
    expect(calls.at(-1)).toBe('seek 20');
    expect(onSkipBlocked).toHaveBeenCalledOnce();
  });
});

describe('videoInfo', () => {
  it('reads a <video> element as player info', () => {
    expect(videoInfo({ currentTime: 12, duration: NaN, paused: false, ended: false, playbackRate: 1.5 })).toEqual({ currentTime: 12, duration: 0, playerState: PLAYING, playbackRate: 1.5 });
    expect(videoInfo({ currentTime: 120, duration: 120, paused: true, ended: true, playbackRate: 1 }).playerState).toBe(PLAYER_STATE.ENDED);
    expect(videoInfo({ currentTime: 5, duration: 120, paused: true, ended: false, playbackRate: 1 }).playerState).toBe(PLAYER_STATE.PAUSED);
  });
});
