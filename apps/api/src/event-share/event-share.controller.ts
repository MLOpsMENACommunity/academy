import { Controller, Delete, Get, Header, HttpCode, Param, Put, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { EVENT_SHARE_MAX_BYTES } from '@academy/shared';
import type { Response } from 'express';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { EventShareService, type StoredImage } from './event-share.service';

function sendImage(res: Response, img: StoredImage, cacheControl: string, crossOrigin = false): void {
  res.setHeader('Content-Type', img.contentType);
  res.setHeader('Content-Length', String(img.body.length));
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', 'inline');
  // The public card: LinkedIn and other link previews fetch it from their own servers and pages.
  if (crossOrigin) res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.end(img.body);
}

/**
 * The "I attended …" share image of a community event (/events). Signed-in routes act only on
 * the caller's own attendance; the card page data and image are public by their unguessable id
 * and answer 404 as soon as the card (or the account) is deleted.
 */
@ApiTags('events')
@Controller('event-share')
export class EventShareController {
  constructor(private readonly share: EventShareService) {}

  /** What the attendee's browser needs to draw their image; `{ attending: false }` for anyone else. */
  @Get('events/:slug/me')
  @Header('Cache-Control', 'private, no-store')
  info(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.share.info(user.id, slug);
  }

  /** The attendee's own check-in photo, for the round frame. */
  @Get('events/:slug/me/photo')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async photo(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Res() res: Response): Promise<void> {
    sendImage(res, await this.share.photo(user.id, slug), 'private, no-store');
  }

  /** Saves the rendered landscape PNG (1200×627, at most 2 MB); a new one replaces the image. */
  @Put('events/:slug/me/card')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: EVENT_SHARE_MAX_BYTES, files: 1, fields: 0 } }))
  save(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @UploadedFile() file?: Express.Multer.File) {
    return this.share.save(user.id, slug, file);
  }

  @Delete('events/:slug/me/card')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('slug') slug: string): Promise<void> {
    await this.share.remove(user.id, slug);
  }

  /** The event's custom background (the team's image, the same for everyone). */
  @Public()
  @Get('events/:slug/background')
  async background(@Param('slug') slug: string, @Res() res: Response): Promise<void> {
    sendImage(res, await this.share.background(slug), 'public, max-age=3600');
  }

  /**
   * The public share page's data (names the attendee, so it is never cached anywhere shared).
   * Its caller is the web server, one address for every visitor, so like the certificate lookup
   * it is limited per visitor by the page (lib/lookup-limiter.ts); ids have 128 random bits.
   */
  @Public()
  @Get('cards/:id')
  @SkipThrottle()
  @Header('Cache-Control', 'private, no-store')
  card(@Param('id') id: string) {
    return this.share.publicCard(id);
  }

  /**
   * The card's PNG, for the page and LinkedIn's preview. Browsers and crawlers may keep it a few
   * minutes; the edge never stores it (deploy/cloudflare/src/edge-cache.ts), so a deleted card's
   * image answers 404 at once here.
   */
  @Public()
  @Get('cards/:id/image.png')
  async image(@Param('id') id: string, @Res() res: Response): Promise<void> {
    sendImage(res, { body: await this.share.publicImage(id), contentType: 'image/png' }, 'public, max-age=600', true);
  }
}
