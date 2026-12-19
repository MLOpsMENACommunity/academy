import { describe, expect, it } from 'vitest';
import { clipLengthSec, formatClipTime, parseClipTime, videoClip } from './video-clip';

describe('parseClipTime', () => {
  it('reads seconds, m:ss and h:mm:ss', () => {
    expect(parseClipTime('')).toBeNull();
    expect(parseClipTime(' 75 ')).toBe(75);
    expect(parseClipTime('1:15')).toBe(75);
    expect(parseClipTime('1:02:15')).toBe(3735);
    expect(parseClipTime('0:00')).toBe(0);
  });
  it('refuses anything else', () => {
    expect(parseClipTime('1:75')).toBeUndefined();
    expect(parseClipTime('a')).toBeUndefined();
    expect(parseClipTime('1:2:3:4')).toBeUndefined();
    expect(parseClipTime('-5')).toBeUndefined();
    expect(parseClipTime('25:00:01')).toBeUndefined();
  });
});

describe('formatClipTime', () => {
  it('round-trips with parseClipTime', () => {
    expect(formatClipTime(75)).toBe('1:15');
    expect(formatClipTime(3735)).toBe('1:02:15');
    for (const s of [0, 59, 600, 3599, 3600, 7322]) expect(parseClipTime(formatClipTime(s))).toBe(s);
  });
});

describe('videoClip', () => {
  it('is null for the whole video', () => {
    expect(videoClip({ videoStartSec: null, videoEndSec: null })).toBeNull();
    expect(videoClip({ videoStartSec: 0, videoEndSec: null })).toBeNull();
  });
  it('gives the part and its length', () => {
    const c = videoClip({ videoStartSec: 1800, videoEndSec: 3000 })!;
    expect(c).toEqual({ startSec: 1800, endSec: 3000 });
    expect(clipLengthSec(c)).toBe(1200);
    expect(clipLengthSec(videoClip({ videoStartSec: 60, videoEndSec: null })!)).toBeNull();
  });
});
