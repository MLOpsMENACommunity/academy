import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { teamPaymentSchema, teamPaymentsImportSchema, type TeamPayment, type TeamPaymentsImportInput } from '@academy/shared';
import { AdminCan, CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { TeamPaymentsService } from './team-payments.service';

/** Admin → Team payments: only admins given TEAM_PAYMENTS (SUPER does not include it). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('TEAM_PAYMENTS')
@Controller('admin/team-payments')
export class TeamPaymentsController {
  constructor(private readonly payments: TeamPaymentsService) {}

  @Get()
  list() {
    return this.payments.list();
  }

  /** Decrypts one person's details; every call is in the audit log. */
  @Get(':id')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  reveal(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.payments.reveal(id, user.id);
  }

  @Post()
  save(@Body(new ZodPipe(teamPaymentSchema)) body: TeamPayment, @CurrentUser() user: AuthUser) {
    return this.payments.save(body, user.id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new ZodPipe(teamPaymentSchema)) body: TeamPayment, @CurrentUser() user: AuthUser) {
    return this.payments.update(id, body, user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.payments.remove(id, user.id);
  }

  @Post('import')
  import(@Body(new ZodPipe(teamPaymentsImportSchema)) body: TeamPaymentsImportInput, @CurrentUser() user: AuthUser) {
    return this.payments.import(body.rows as TeamPayment[], user.id);
  }
}
