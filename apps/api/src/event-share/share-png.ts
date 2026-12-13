import { BadRequestException } from '@nestjs/common';
import { EVENT_SHARE_LANDSCAPE, EVENT_SHARE_MAX_BYTES } from '@academy/shared';
import { detectFileType } from '../storage/file-type';

/** Width and height from a PNG's IHDR chunk, or null when the bytes aren't a PNG. */
export function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (detectFileType(buf) !== 'image/png' || buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('latin1') !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/**
 * Checks an uploaded share image: present, at most 2 MB, a real PNG (by its bytes, never the
 * name or the client's Content-Type) and exactly the landscape size the template draws.
 */
export function assertSharePng(file: Pick<Express.Multer.File, 'buffer' | 'size'> | undefined): Buffer {
  if (!file?.buffer?.length) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'No image was sent' });
  if (file.size > EVENT_SHARE_MAX_BYTES || file.buffer.length > EVENT_SHARE_MAX_BYTES) {
    throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'The image must be 2 MB or smaller' });
  }
  const size = pngSize(file.buffer);
  if (!size) throw new BadRequestException({ code: 'FILE_TYPE', message: 'The image must be a PNG' });
  if (size.width !== EVENT_SHARE_LANDSCAPE.width || size.height !== EVENT_SHARE_LANDSCAPE.height) {
    throw new BadRequestException({ code: 'IMAGE_SIZE', message: `The image must be ${EVENT_SHARE_LANDSCAPE.width}×${EVENT_SHARE_LANDSCAPE.height}` });
  }
  return file.buffer;
}
