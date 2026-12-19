import { Module } from '@nestjs/common';
import { TeamPaymentsController } from './team-payments.controller';
import { TeamPaymentsLookupController } from './team-payments-lookup.controller';
import { TeamPaymentsService } from './team-payments.service';

@Module({ controllers: [TeamPaymentsController, TeamPaymentsLookupController], providers: [TeamPaymentsService] })
export class TeamPaymentsModule {}
