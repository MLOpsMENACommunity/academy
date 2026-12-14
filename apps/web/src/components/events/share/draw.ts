'use client';

import { EVENT_SHARE_LANDSCAPE, EVENT_SHARE_SQUARE } from '@academy/shared';
import { fitText, hasArabic, type Fitted } from '@/lib/share-card';

/**
 * The "classic" share template, drawn on a <canvas> in the attendee's browser (no server
 * rendering). Brand palette from globals.css: slate ink, the logo's four colours as a bar and a
 * ring, teal for the address. English text; names in Arabic are drawn right to left.
 */

export type CardFormat = 'landscape' | 'square';

export interface CardData {
  line: string;
  name: string;
  headline: string;
  date: string;
  place: string;
  partner: string;
}

export interface CardAssets {
  photo: CanvasImageSource | null;
  logo: HTMLImageElement | null;
  background: CanvasImageSource | null;
}

export const CARD_SIZE: Record<CardFormat, { width: number; height: number }> = { landscape: EVENT_SHARE_LANDSCAPE, square: EVENT_SHARE_SQUARE };

const INK = '#161d29';
const ON_DARK = '#d5dbe2';
const MUTED = '#5b6472';
const TEAL = '#097a88';
const LINE = '#e4e7eb';
const PAPER = '#ffffff';
const LOGO = ['#16c6d8', '#72b97b', '#e5a13a', '#ff9912'] as const;
const SITE = 'academy.mlopsmena.com';
/** The logo's aspect ratio (public/logo.svg viewBox 344 × 194). */
const LOGO_RATIO = 344 / 194;

type Weight = 400 | 500 | 600;

function font(weight: Weight, size: number, text = ''): string {
  const families = hasArabic(text) ? '"IBM Plex Sans Arabic", "IBM Plex Sans"' : '"IBM Plex Sans", "IBM Plex Sans Arabic"';
  return `${weight} ${size}px ${families}, system-ui, sans-serif`;
}

/** Loads the fonts the template uses (the site's own self-hosted IBM Plex). Never throws. */
export async function loadCardFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const loads = ([400, 500, 600] as const).flatMap((w) => [
    document.fonts.load(`${w} 32px "IBM Plex Sans"`, 'Aa'),
    document.fonts.load(`${w} 32px "IBM Plex Sans Arabic"`, 'مرحبا'),
  ]);
  await Promise.allSettled(loads);
}

/** The logo as an <img> the canvas can draw everywhere (an SVG needs a width and height for Firefox). */
export async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const svg = await (await fetch('/logo.svg')).text();
    const sized = svg.replace('<svg ', `<svg width="${Math.round(194 * LOGO_RATIO * 2)}" height="${194 * 2}" `);
    return await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`);
  } catch {
    return null;
  }
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

function sizeOf(img: CanvasImageSource): { w: number; h: number } {
  if (img instanceof HTMLImageElement) return { w: img.naturalWidth || img.width, h: img.naturalHeight || img.height };
  if (typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) return { w: img.width, h: img.height };
  const any = img as { width: number | SVGAnimatedLength; height: number | SVGAnimatedLength };
  return { w: typeof any.width === 'number' ? any.width : 1, h: typeof any.height === 'number' ? any.height : 1 };
}

/** Draws an image to fill a box, cropped from its centre (CSS object-fit: cover). */
function cover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, x: number, y: number, w: number, h: number): void {
  const { w: iw, h: ih } = sizeOf(img);
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

class Painter {
  constructor(readonly ctx: CanvasRenderingContext2D) {}

  fit(text: string, weight: Weight, opts: { max: number; min: number; maxWidth: number; maxLines: number }): Fitted {
    return fitText(text, {
      ...opts,
      measure: (t, size) => {
        this.ctx.font = font(weight, size, t);
        return this.ctx.measureText(t).width;
      },
    });
  }

  /** Lines from the top `y`; returns the y below the last line. */
  lines(f: Fitted, weight: Weight, color: string, x: number, y: number, align: CanvasTextAlign, leading = 1.2): number {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.textBaseline = 'top';
    ctx.textAlign = align;
    const step = Math.round(f.size * leading);
    f.lines.forEach((line, i) => {
      ctx.font = font(weight, f.size, line);
      // Arabic (and mixed) text: the browser shapes it and orders it right to left.
      ctx.direction = hasArabic(line) ? 'rtl' : 'ltr';
      ctx.fillText(line, x, y + i * step);
    });
    ctx.direction = 'ltr';
    return y + f.lines.length * step;
  }

  height(f: Fitted, leading = 1.2): number {
    return f.lines.length * Math.round(f.size * leading);
  }

  /** The logo's four colours, as the short bar under the headline. */
  bar(x: number, y: number, segment: number, gap: number, h = 6): void {
    LOGO.forEach((c, i) => {
      this.ctx.fillStyle = c;
      this.ctx.fillRect(x + i * (segment + gap), y, segment, h);
    });
  }

  /** The full-width strip along the bottom edge. */
  strip(width: number, y: number, h: number): void {
    const w = width / LOGO.length;
    LOGO.forEach((c, i) => {
      this.ctx.fillStyle = c;
      this.ctx.fillRect(Math.round(i * w), y, Math.ceil(w), h);
    });
  }

  /** A faint dot grid on the dark panel. */
  dots(x: number, y: number, w: number, h: number, gap = 24): void {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let yy = y + gap / 2; yy < y + h; yy += gap) {
      for (let xx = x + gap / 2; xx < x + w; xx += gap) {
        ctx.beginPath();
        ctx.arc(xx, yy, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** The dark panel: ink, or the event's own background under an ink veil, with the dot grid. */
  panel(x: number, y: number, w: number, h: number, background: CanvasImageSource | null): void {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = INK;
    ctx.fillRect(x, y, w, h);
    if (background) {
      cover(ctx, background, x, y, w, h);
      ctx.fillStyle = 'rgba(22,29,41,0.62)';
      ctx.fillRect(x, y, w, h);
    } else {
      this.dots(x, y, w, h);
    }
    ctx.restore();
  }

  /** The round photo (or the logo on white) inside a ring of the logo's four colours. */
  portrait(cx: number, cy: number, r: number, assets: CardAssets): void {
    const { ctx } = this;
    // Ring: four arcs with small gaps, starting top-left.
    const ringR = r + 18;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    LOGO.forEach((c, i) => {
      const start = -Math.PI * 0.75 + (i * Math.PI) / 2 + 0.09;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, start, start + Math.PI / 2 - 0.18);
      ctx.stroke();
    });
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = PAPER;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    if (assets.photo) {
      cover(ctx, assets.photo, cx - r, cy - r, r * 2, r * 2);
    } else if (assets.logo) {
      const w = r * 1.35;
      const h = w / LOGO_RATIO;
      ctx.drawImage(assets.logo, cx - w / 2, cy - h / 2, w, h);
    }
    ctx.restore();
  }

  /** Logo and "MLOps MENA" wordmark; `y` is the logo's top. */
  brand(x: number, y: number, logoH: number, color: string, logo: HTMLImageElement | null, size: number): void {
    const { ctx } = this;
    const logoW = logoH * LOGO_RATIO;
    if (logo) ctx.drawImage(logo, x, y, logoW, logoH);
    ctx.font = font(600, size);
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    ctx.fillText('MLOps MENA', x + (logo ? logoW + 14 : 0), y + logoH / 2 + 1);
  }

  /** "In partnership with X" (left) and the academy's address (right) on one baseline. */
  footer(left: number, right: number, y: number, partner: string, size: number): void {
    const { ctx } = this;
    ctx.textBaseline = 'middle';
    ctx.direction = 'ltr';
    ctx.font = font(600, size);
    ctx.fillStyle = TEAL;
    ctx.textAlign = 'right';
    ctx.fillText(SITE, right, y);
    const siteW = ctx.measureText(SITE).width;
    if (!partner) return;
    const room = right - left - siteW - 32;
    const lead = 'In partnership with ';
    ctx.font = font(400, size);
    const leadW = ctx.measureText(lead).width;
    const p = this.fit(partner, 600, { max: size, min: size, maxWidth: Math.max(40, room - leadW), maxLines: 1 });
    ctx.font = font(400, size);
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.fillText(lead, left, y);
    const name = p.lines[0] ?? '';
    ctx.font = font(600, size, name);
    ctx.fillStyle = INK;
    // 'left' places the text's left edge at x whatever the direction, so an Arabic name sits in the same place.
    ctx.direction = hasArabic(name) ? 'rtl' : 'ltr';
    ctx.fillText(name, left + leadW, y);
    ctx.direction = 'ltr';
  }
}

function drawLandscape(p: Painter, d: CardData, a: CardAssets): void {
  const { ctx } = p;
  const { width: W, height: H } = EVENT_SHARE_LANDSCAPE;
  const STRIP = 8;
  const PANEL = 430;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // Left: the portrait on the dark panel, with the date and place under it.
  p.panel(0, 0, PANEL, H - STRIP, a.background);
  const cx = PANEL / 2;
  p.portrait(cx, 248, 134, a);
  const date = p.fit(d.date, 600, { max: 26, min: 20, maxWidth: PANEL - 72, maxLines: 1 });
  let y = p.lines(date, 600, PAPER, cx, 438, 'center');
  const place = p.fit(d.place, 400, { max: 20, min: 16, maxWidth: PANEL - 72, maxLines: 2 });
  p.lines(place, 400, ON_DARK, cx, y + 8, 'center', 1.3);

  // Right: brand, the line, the colour bar, the attendee, the footer.
  const X = PANEL + 64;
  const R = W - 60;
  const MAXW = R - X;
  p.brand(X, 50, 32, INK, a.logo, 24);

  const line = p.fit(d.line, 600, { max: 52, min: 32, maxWidth: MAXW, maxLines: 3 });
  const name = p.fit(d.name, 600, { max: 38, min: 26, maxWidth: MAXW, maxLines: 2 });
  const headlineLines = name.lines.length > 1 || line.lines.length > 2 ? 1 : 2;
  const headline = p.fit(d.headline, 400, { max: 24, min: 18, maxWidth: MAXW, maxLines: headlineLines });
  const BAR_GAP = 30;
  const blockH = p.height(line, 1.16) + BAR_GAP + 6 + BAR_GAP + p.height(name, 1.18) + (headline.lines.length ? 10 + p.height(headline, 1.3) : 0);
  const top = 118;
  const bottom = H - STRIP - 92;
  y = top + Math.max(0, (bottom - top - blockH) / 2);
  y = p.lines(line, 600, INK, X, y, 'left', 1.16);
  p.bar(X, y + BAR_GAP, 34, 6);
  y += BAR_GAP + 6 + BAR_GAP;
  y = p.lines(name, 600, INK, X, y, 'left', 1.18);
  if (headline.lines.length) p.lines(headline, 400, MUTED, X, y + 10, 'left', 1.3);

  ctx.fillStyle = LINE;
  ctx.fillRect(X, H - STRIP - 76, MAXW, 1);
  p.footer(X, R, H - STRIP - 38, d.partner, 19);
  p.strip(W, H - STRIP, STRIP);
}

function drawSquare(p: Painter, d: CardData, a: CardAssets): void {
  const { ctx } = p;
  const { width: W, height: H } = EVENT_SHARE_SQUARE;
  const STRIP = 10;
  const BAND = 500;
  const cx = W / 2;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  p.panel(0, 0, W, BAND, a.background);
  p.brand(64, 56, 36, PAPER, a.logo, 26);
  p.portrait(cx, 286, 150, a);

  const MAXW = W - 160;
  const line = p.fit(d.line, 600, { max: 58, min: 36, maxWidth: MAXW, maxLines: 3 });
  const name = p.fit(d.name, 600, { max: 44, min: 28, maxWidth: MAXW, maxLines: 2 });
  const headline = p.fit(d.headline, 400, { max: 28, min: 20, maxWidth: MAXW, maxLines: name.lines.length > 1 ? 1 : 2 });
  const details = p.fit([d.date, d.place].filter(Boolean).join('  ·  '), 400, { max: 24, min: 18, maxWidth: MAXW, maxLines: 2 });
  const GAP = 26;
  const blockH =
    p.height(line, 1.16) + GAP + 6 + GAP + p.height(name, 1.18) + (headline.lines.length ? 8 + p.height(headline, 1.3) : 0) + (details.lines.length ? 22 + p.height(details, 1.3) : 0);
  const top = BAND + 52;
  const bottom = H - STRIP - 104;
  let y = top + Math.max(0, (bottom - top - blockH) / 2);
  y = p.lines(line, 600, INK, cx, y, 'center', 1.16);
  const seg = 40;
  const gap = 6;
  p.bar(cx - (seg * 4 + gap * 3) / 2, y + GAP, seg, gap);
  y += GAP + 6 + GAP;
  y = p.lines(name, 600, INK, cx, y, 'center', 1.18);
  if (headline.lines.length) y = p.lines(headline, 400, MUTED, cx, y + 8, 'center', 1.3);
  if (details.lines.length) p.lines(details, 400, MUTED, cx, y + 22, 'center', 1.3);

  ctx.fillStyle = LINE;
  ctx.fillRect(64, H - STRIP - 86, W - 128, 1);
  p.footer(64, W - 64, H - STRIP - 44, d.partner, 22);
  p.strip(W, H - STRIP, STRIP);
}

/** Draws the card on `canvas`, resizing it to the format. */
export function drawCard(canvas: HTMLCanvasElement, format: CardFormat, data: CardData, assets: CardAssets): void {
  const size = CARD_SIZE[format];
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingQuality = 'high';
  const painter = new Painter(ctx);
  if (format === 'landscape') drawLandscape(painter, data, assets);
  else drawSquare(painter, data, assets);
}

/** The card as a PNG. */
export function cardBlob(format: CardFormat, data: CardData, assets: CardAssets): Promise<Blob> {
  const canvas = document.createElement('canvas');
  drawCard(canvas, format, data, assets);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}
