/** Escapes text for an SVG/XML text node. */
function xml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
}

/**
 * A tile that repeats across the quiz questions: the student's "name · email" at an angle, faint
 * enough to read the question through it in light and dark themes. A data: URL (an image, not
 * text) so it can't be selected and adds nothing to what screen readers hear.
 */
export function watermarkSvg(text: string): string {
  const label = xml(text.slice(0, 160));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160">` +
    `<text x="160" y="85" text-anchor="middle" transform="rotate(-20 160 80)" font-family="system-ui, sans-serif" font-size="13" fill="rgb(128,128,128)" fill-opacity="0.28">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
