import { describe, expect, it, vi } from 'vitest';
import { clipPlayer } from './clip-player';
import { PLAYER_STATE } from './youtube-messages';

const fakeDriver = () => ({ play: vi.fn(), pause: vi.fn(), seek: vi.fn(), setRate: vi.fn(), exitFullscreen: vi.fn() });

describe('clipPlayer', () => {
  it('passes everything through without a clip', () => {
    const d = fakeDriver();
    const { driver, map } = clipPlayer(d, null);
    expect(driver).toBe(d);
    expect(map({ currentTime: 12, duration: 100 })).toEqual({ currentTime: 12, duration: 100 });
  });

  it('shows the part as the whole video and shifts seeks back', () => {
    const d = fakeDriver();
    const { driver, map } = clipPlayer(d, { startSec: 600, endSec: 1800 });
    expect(map({ currentTime: 630, duration: 5400, playerState: PLAYER_STATE.PLAYING })).toEqual({ currentTime: 30, duration: 1200, playerState: PLAYER_STATE.PLAYING });
    driver.seek(100);
    expect(d.seek).toHaveBeenLastCalledWith(700);
  });

  it('runs to the end of the video when the part has no end', () => {
    const { map } = clipPlayer(fakeDriver(), { startSec: 60, endSec: null });
    expect(map({ currentTime: 120, duration: 600 })).toEqual({ currentTime: 60, duration: 540 });
  });

  it('pauses at the part end and reports the end once', () => {
    const d = fakeDriver();
    const { driver, map } = clipPlayer(d, { startSec: 600, endSec: 1800 });
    map({ playerState: PLAYER_STATE.PLAYING });
    expect(map({ currentTime: 1799.8 })).toEqual({ currentTime: 1200, playerState: PLAYER_STATE.ENDED });
    expect(d.pause).toHaveBeenCalledTimes(1);
    expect(map({ currentTime: 1800.2, playerState: PLAYER_STATE.PAUSED })).toEqual({ currentTime: 1200, playerState: PLAYER_STATE.PAUSED });
    expect(map({ currentTime: 1800.2 }).playerState).toBeUndefined();
    // Played again: from the part's start.
    driver.play();
    expect(d.seek).toHaveBeenLastCalledWith(600);
    expect(d.play).toHaveBeenCalled();
  });

  it('brings a playing video back to the part start, but never starts one by itself', () => {
    const d = fakeDriver();
    const { map } = clipPlayer(d, { startSec: 600, endSec: 1800 });
    expect(map({ currentTime: 0, playerState: -1 }).currentTime).toBe(0);
    expect(d.seek).not.toHaveBeenCalled();
    map({ currentTime: 20, playerState: PLAYER_STATE.PLAYING });
    expect(d.seek).toHaveBeenCalledWith(600);
  });

  it("reports YouTube's own end (the embed's end parameter) as the end", () => {
    const { map } = clipPlayer(fakeDriver(), { startSec: 0, endSec: 900 });
    expect(map({ playerState: PLAYER_STATE.ENDED })).toEqual({ playerState: PLAYER_STATE.ENDED });
  });
});
