import { describe, expect, it } from 'vitest';
import { watermarkSvg } from './quiz-watermark';

describe('watermarkSvg', () => {
  it('draws the text, escaped, in an SVG data URL', () => {
    const url = watermarkSvg('Aya <x> & "y" · a@b.co');
    expect(url.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    const svg = decodeURIComponent(url.split(',')[1]!);
    expect(svg).toContain('Aya &lt;x&gt; &amp; &quot;y&quot; · a@b.co');
    expect(svg).not.toContain('<x>');
  });

  it('keeps Arabic names', () => {
    const svg = decodeURIComponent(watermarkSvg('آية ناصر · a@b.co').split(',')[1]!);
    expect(svg).toContain('آية ناصر');
  });
});
