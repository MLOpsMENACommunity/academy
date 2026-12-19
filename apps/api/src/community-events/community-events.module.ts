import { Module } from '@nestjs/common';
import { EventsModule } from '../events/events.module';
import { AdminCommunityEventsController, CommunityEventsController } from './community-events.controller';
import { CommunityEventsService } from './community-events.service';
import { EventPhotosService } from './event-photos.service';

/** The Events section (/events): community events, the venue QR check-in, attendees and photo galleries. */
@Module({
  imports: [EventsModule],
  controllers: [CommunityEventsController, AdminCommunityEventsController],
  providers: [CommunityEventsService, EventPhotosService],
  exports: [CommunityEventsService],
})
export class CommunityEventsModule {}
