import qrcode from 'qrcode-generator';

/**
 * A QR code of the InstaPay payment link, as an SVG data URL the payment pages show as an image
 * (scanned with a phone camera, it opens InstaPay). Null for an empty link.
 */
export function instapayQr(link: string): string | null {
  if (!link) return null;
  const code = qrcode(0, 'M');
  code.addData(link);
  code.make();
  const svg = code.createSvgTag({ cellSize: 8, margin: 4, scalable: true });
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
