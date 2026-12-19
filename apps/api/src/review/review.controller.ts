import { Body, Controller, Get, Header, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { reviewDoneSchema, type ReviewDoneInput, type ReviewDto } from '@academy/shared';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ReviewService } from './review.service';

/** Review cards: what the signed-in student should revise, from their own quizzes and games. */
@ApiTags('review')
@Controller('me/review')
export class ReviewController {
  constructor(private readonly review: ReviewService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: AuthUser): Promise<ReviewDto> {
    return this.review.list(user);
  }

  /** Tick "Got it" (done: true) or undo it (done: false). */
  @Post('done')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async done(@CurrentUser() user: AuthUser, @Body(new ZodPipe(reviewDoneSchema)) body: ReviewDoneInput): Promise<void> {
    await this.review.mark(user, body);
  }
}
