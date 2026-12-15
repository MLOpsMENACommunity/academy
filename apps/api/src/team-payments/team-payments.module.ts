import { Module } from '@nestjs/common';
import { TeamPaymentsController } from './team-payments.controller';
import { TeamPaymentsService } from './team-payments.service';

@Module({ controllers: [TeamPaymentsController], providers: [TeamPaymentsService] })
export class TeamPaymentsModule {}
