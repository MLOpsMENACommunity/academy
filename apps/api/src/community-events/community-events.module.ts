import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { AdminCommunityEventsController, CommunityEventsController } from './community-events.controller';
import { CommunityEventsService } from './community-events.service';

/** The Events section (/events): community events, the venue QR check-in and attendees. */
@Module({
  imports: [EventsModule],
  controllers: [CommunityEventsController, AdminCommunityEventsController],
  providers: [CommunityEventsService],
  exports: [CommunityEventsService],
})
export class CommunityEventsModule {}
