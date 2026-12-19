/**
 * A part of a longer video: a self-paced lesson can play only seconds [startSec, endSec) of its
 * YouTube (or hosted) video, so one long recording becomes several ~20-30 minute lessons
 * ("Session 3, part 2 of 3"). Everything the lesson tracks (position, stretches watched, video
 * question times, the 95% rule) counts from the part's start: second 0 is `startSec`.
 */
export interface VideoClip {
  startSec: number;
  /** Null: to the end of the video. */
  endSec: number | null;
}

/** The longest video a clip can point into (24 h). */
export const CLIP_MAX_SEC = 24 * 3600;

/** A lesson's clip from its stored columns; null when it plays the whole video. */
export function videoClip(s: { videoStartSec: number | null; videoEndSec: number | null }): VideoClip | null {
  const startSec = s.videoStartSec ?? 0;
  const endSec = s.videoEndSec ?? null;
  if (startSec <= 0 && endSec === null) return null;
  return { startSec, endSec };
}

/** The clip's length in seconds, or null when it runs to the (unknown) end of the video. */
export function clipLengthSec(clip: VideoClip): number | null {
  return clip.endSec === null ? null : Math.max(0, clip.endSec - clip.startSec);
}

/**
 * A time typed by an admin: "75" (seconds), "1:15" (m:ss) or "1:02:15" (h:mm:ss). Empty: null.
 * Anything else: undefined (invalid).
 */
export function parseClipTime(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return undefined;
  const parts = t.split(':').map(Number);
  if (parts.slice(1).some((p) => p > 59)) return undefined;
  const sec = parts.reduce((acc, p) => acc * 60 + p, 0);
  return sec <= CLIP_MAX_SEC ? sec : undefined;
}

/** Seconds as "m:ss", or "h:mm:ss" from one hour. */
export function formatClipTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
