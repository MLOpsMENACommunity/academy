import { Body, Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  placementAnswerInputSchema,
  placementIntegrityInputSchema,
  type MyRoadmapDto,
  type PlacementAnswerInput,
  type PlacementAttemptDto,
  type PlacementHomeDto,
  type PlacementIntegrityInput,
} from '@academy/shared';
import { CurrentUser, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PlacementTestService } from './placement-test.service';

/** The placement test, for any signed-in user: my domains, start, answer, result. */
@ApiTags('placement')
@Controller('placement')
export class PlacementController {
  constructor(private readonly test: PlacementTestService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  home(@CurrentUser() user: AuthUser): Promise<PlacementHomeDto> {
    return this.test.home(user.id);
  }

  @Get('roadmap')
  @Header('Cache-Control', 'private, no-store')
  roadmap(@CurrentUser() user: AuthUser): Promise<MyRoadmapDto> {
    return this.test.roadmap(user.id);
  }

  @Post(':domain/start')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  start(@CurrentUser() user: AuthUser, @Param('domain') domain: string): Promise<PlacementAttemptDto> {
    return this.test.start(user.id, domain);
  }

  @Get('attempts/:id')
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<PlacementAttemptDto> {
    return this.test.get(user.id, id);
  }

  @Post('attempts/:id/answer')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  answer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(placementAnswerInputSchema)) body: PlacementAnswerInput,
  ): Promise<PlacementAttemptDto> {
    return this.test.answer(user.id, id, body);
  }

  @Post('attempts/:id/integrity')
  @HttpCode(204)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async integrity(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(placementIntegrityInputSchema)) body: PlacementIntegrityInput,
  ): Promise<void> {
    await this.test.integrity(user.id, id, body.kind);
  }
}
