import { Body, Controller, Headers, HttpCode, Inject, NotFoundException, Post, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { timingSafeEqual } from 'node:crypto';
import { teamPaymentLookupSchema, type TeamPaymentLookupDto } from '@academy/shared';
import { Public } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { TeamPaymentsService } from './team-payments.service';

/**
 * Server to server only: the internal team site shows the Board a member's payment details on
 * their profile. /api/internal/* is never reachable from outside (nginx and the Worker answer 404);
 * the site reaches the API over the server's private Docker network, with TEAM_LOOKUP_TOKEN.
 */
@ApiExcludeController()
@Controller('internal/team-payments')
export class TeamPaymentsLookupController {
  constructor(
    private readonly payments: TeamPaymentsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('lookup')
  @HttpCode(200)
  lookup(
    @Headers('x-team-lookup-token') token: string | undefined,
    @Body(new ZodPipe(teamPaymentLookupSchema)) body: { emails: string[]; viewer: string },
  ): Promise<TeamPaymentLookupDto> {
    if (!this.env.TEAM_LOOKUP_TOKEN) throw new NotFoundException();
    const a = Buffer.from(token ?? '');
    const b = Buffer.from(this.env.TEAM_LOOKUP_TOKEN);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    return this.payments.lookup(body.emails, body.viewer);
  }
}
