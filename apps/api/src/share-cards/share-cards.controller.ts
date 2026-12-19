import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import {
  shareCardCreateSchema,
  type ShareCardCreateInput,
  type ShareCardDto,
} from '@academy/shared';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ShareCardsService } from './share-cards.service';

@ApiTags('share-cards')
@Controller('share-cards')
export class ShareCardsController {
  constructor(private readonly cards: ShareCardsService) {}

  /** Share a passed quiz (QUIZ + submission id) or a finished game (SPEED/DAILY/CUP + round id, LIVE + game id). 409 SHARE_NOT_READY. */
  @Post()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(shareCardCreateSchema)) body: ShareCardCreateInput,
  ): Promise<ShareCardDto> {
    return this.cards.create(user, body);
  }

  /**
   * The public page's data. Like certificates, the caller is the web server (one address for
   * every visitor), so it isn't limited per IP here; an id has 96 random bits.
   */
  @Public()
  @Get(':id')
  @SkipThrottle()
  @Header('Cache-Control', 'no-store')
  view(@Param('id') id: string): Promise<ShareCardDto> {
    return this.cards.view(id);
  }

  /** Stop sharing: the page and its picture go at once. */
  @Delete(':id')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.cards.revoke(user, id);
  }
}
