/**
 * Pure helpers for the "I attended …" share image (drawn on a canvas in
 * components/events/share/draw.ts). Kept free of the DOM so they can be unit-tested.
 */

/** Width of `text` at font size `size`, in pixels (a canvas measureText in the browser). */
export type Measure = (text: string, size: number) => number;

export interface Fitted {
  size: number;
  lines: string[];
}

const ELLIPSIS = '…';

/** Cuts `text` to the longest prefix that fits with an ellipsis. */
export function truncate(text: string, size: number, maxWidth: number, measure: Measure): string {
  if (measure(text, size) <= maxWidth) return text;
  const chars = Array.from(text);
  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (measure(chars.slice(0, mid).join('').trimEnd() + ELLIPSIS, size) <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return chars.slice(0, lo).join('').trimEnd() + ELLIPSIS;
}

/** Greedy word wrap at one size. A single word wider than the line is kept whole (the caller truncates). */
export function wrap(text: string, size: number, maxWidth: number, measure: Measure): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (!line || measure(next, size) <= maxWidth) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * The largest size (from `max` down to `min`, in `step`s) at which `text` wraps into at most
 * `maxLines` lines that each fit `maxWidth`. When even `min` doesn't fit, the text is wrapped at
 * `min`, cut to `maxLines`, and the last line (and any over-long word) ends with an ellipsis.
 */
export function fitText(text: string, opts: { max: number; min: number; step?: number; maxWidth: number; maxLines: number; measure: Measure }): Fitted {
  const { max, min, maxWidth, maxLines, measure } = opts;
  const step = opts.step ?? 2;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return { size: max, lines: [] };
  for (let size = max; size >= min; size -= step) {
    const lines = wrap(clean, size, maxWidth, measure);
    if (lines.length <= maxLines && lines.every((l) => measure(l, size) <= maxWidth)) return { size, lines };
  }
  const all = wrap(clean, min, maxWidth, measure);
  const lines = all.slice(0, maxLines);
  if (all.length > maxLines) lines[maxLines - 1] = `${lines[maxLines - 1]} ${all.slice(maxLines).join(' ')}`;
  return { size: min, lines: lines.map((l) => truncate(l, min, maxWidth, measure)) };
}

/** Whether a text contains Arabic letters (drawn right to left). */
export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

/** "10 December 2026" in Cairo time (the card is English). */
export function cardDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(iso));
}

/** "Badr University in Assiut (BUA), Assiut", without repeating a city the venue already names. */
export function cardPlace(venue: string, city: string): string {
  const v = venue.trim();
  const c = city.trim();
  if (!v) return c;
  if (!c || v.toLowerCase().includes(c.toLowerCase())) return v;
  return `${v}, ${c}`;
}
