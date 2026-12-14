import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  PLACEMENT_DOMAINS,
  placementImportSchema,
  placementQuestionPatchSchema,
  type AdminPlacementOverviewDto,
  type AdminPlacementQuestionDto,
  type PlacementDomain,
  type PlacementImportInput,
  type PlacementImportResultDto,
  type PlacementQuestionPatch,
} from '@academy/shared';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { PlacementBankService } from './placement-bank.service';

/** Admin → Placement: the placement test's question bank. */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC')
@Controller('admin/placement')
export class AdminPlacementController {
  constructor(private readonly bank: PlacementBankService) {}

  @Get()
  overview(): Promise<AdminPlacementOverviewDto> {
    return this.bank.overview();
  }

  /** Every question of one domain, or of all when none is given (the export). */
  @Get('questions')
  list(@Query('domain') domain?: string): Promise<AdminPlacementQuestionDto[]> {
    if (domain !== undefined && !(PLACEMENT_DOMAINS as readonly string[]).includes(domain))
      throw new BadRequestException('Unknown domain');
    return this.bank.list(domain as PlacementDomain | undefined);
  }

  @Post('import')
  @HttpCode(200)
  import(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(placementImportSchema)) body: PlacementImportInput,
  ): Promise<PlacementImportResultDto> {
    return this.bank.import(body, user.id);
  }

  @Patch('questions/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(placementQuestionPatchSchema)) body: PlacementQuestionPatch,
  ): Promise<AdminPlacementQuestionDto> {
    return this.bank.setActive(id, body.active, user.id);
  }

  @Delete('questions/:id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.bank.delete(id, user.id);
  }
}
