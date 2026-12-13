import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { AdminEventCertificatesController, EventProjectsController } from './event-certificates.controller';
import { EventCertificatesService } from './event-certificates.service';
import { EventProjectsService } from './event-projects.service';

/**
 * Community events: certificates (attendance, completion) and the final project. Event
 * certificates join the course certificates' public page, PDF routes and "My certificates"
 * through CertificatesService.addSource (see EventCertificatesService.onModuleInit).
 */
@Module({
  imports: [CertificatesModule],
  controllers: [EventProjectsController, AdminEventCertificatesController],
  providers: [EventCertificatesService, EventProjectsService],
  // issueAttendance(attendanceId) for an automatic issue at check-in.
  exports: [EventCertificatesService],
})
export class EventCertificatesModule {}
