import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { PUBLIC_PHOTO_MAX_BYTES, publicProfileUpdateSchema, type MyPublicProfileDto, type PublicProfileDto, type PublicProfileUpdate } from '@academy/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { AdminCan, CurrentUser, Public, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PublicProfilesService } from './public-profiles.service';

function sendImage(res: Response, img: { body: Buffer; contentType: string }, cache: string): void {
  res.setHeader('Content-Type', img.contentType);
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(img.body);
}

const photoUpload = FileInterceptor('photo', { limits: { fileSize: PUBLIC_PHOTO_MAX_BYTES, files: 1 } });

/** The student's own public page settings (Profile → Public page). */
@ApiTags('public-profiles')
@Controller('me/public-profile')
export class MyPublicProfileController {
  constructor(private readonly pages: PublicProfilesService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser): Promise<MyPublicProfileDto> {
    return this.pages.mine(user);
  }

  @Put()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  update(@CurrentUser() user: AuthUser, @Body(new ZodPipe(publicProfileUpdateSchema)) body: PublicProfileUpdate): Promise<MyPublicProfileDto> {
    return this.pages.update(user, body);
  }

  @Post('photo')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photoUpload)
  photo(@CurrentUser() user: AuthUser, @UploadedFile() file?: Express.Multer.File): Promise<MyPublicProfileDto> {
    return this.pages.setPhoto(user, file);
  }

  @Delete('photo')
  removePhoto(@CurrentUser() user: AuthUser): Promise<MyPublicProfileDto> {
    return this.pages.removePhoto(user);
  }

  @Get('photo')
  async myPhoto(@CurrentUser() user: AuthUser, @Res() res: Response): Promise<void> {
    sendImage(res, await this.pages.myPhoto(user), 'private, no-store');
  }
}

/**
 * Public pages. Like certificates, the caller is usually the web server (one address for
 * every visitor), so the data route isn't limited per IP here.
 */
@ApiTags('public-profiles')
@Controller('u')
export class PublicProfilesController {
  constructor(private readonly pages: PublicProfilesService) {}

  @Public()
  @Get(':handle')
  @SkipThrottle()
  view(@Param('handle') handle: string): Promise<PublicProfileDto> {
    return this.pages.publicView(handle);
  }

  /** The photo: the URL carries the photo version, so a short shared cache is safe; a page turned off stops it within minutes. */
  @Public()
  @Get(':handle/photo')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async photo(@Param('handle') handle: string, @Res() res: Response): Promise<void> {
    sendImage(res, await this.pages.publicPhoto(handle), 'public, max-age=300');
  }
}

/** Admin → Students → Public pages: see published pages and take one down. */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC')
@Controller('admin/public-profiles')
export class AdminPublicProfilesController {
  constructor(private readonly pages: PublicProfilesService) {}

  @Get()
  list() {
    return this.pages.adminList();
  }

  @Put(':userId/hidden')
  @HttpCode(204)
  hide(@CurrentUser() user: AuthUser, @Param('userId') userId: string, @Body(new ZodPipe(z.object({ hidden: z.boolean() }))) body: { hidden: boolean }): Promise<void> {
    return this.pages.adminHide(user, userId, body.hidden);
  }
}
