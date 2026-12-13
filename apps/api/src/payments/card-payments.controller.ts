import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { LOCALES, type CardCheckoutDto, type CardCheckoutStartDto } from '@academy/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { CardPaymentsService } from './card-payments.service';

const startSchema = z.object({ locale: z.enum(LOCALES).default('en') });

@ApiTags('payments')
@Controller()
export class CardPaymentsController {
  constructor(private readonly cards: CardPaymentsService) {}

  /** Starts an XPay checkout for the course price; the answer is the page to open. */
  @Post('me/applications/:id/card-checkout')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  start(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(startSchema)) body: z.infer<typeof startSchema>,
  ): Promise<CardCheckoutStartDto> {
    return this.cards.start(user, id, body.locale);
  }

  /** The latest checkout, read back from XPay while it is still waiting. */
  @Get('me/applications/:id/card-checkout')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  latest(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<CardCheckoutDto | null> {
    return this.cards.latest(user.id, id);
  }

  /** XPay's server calls this; the body is raw (setup.ts) so the signature can be checked. */
  @Public()
  @Post('webhooks/xpay')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async webhook(@Req() req: Request, @Headers('xpay-signature') signature?: string): Promise<{ received: true }> {
    await this.cards.handleWebhook(Buffer.isBuffer(req.body) ? req.body : undefined, signature);
    return { received: true };
  }
}
