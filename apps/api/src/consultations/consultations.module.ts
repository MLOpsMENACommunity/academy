import { Module } from '@nestjs/common';
import { AdminConsultationCouponsController, AdminConsultationsController, ConsultationsController, ExpertConsultationsController } from './consultations.controller';
import { ConsultationJobs } from './consultations.jobs';
import { ConsultationCouponsService } from './consultation-coupons.service';
import { ConsultationsService } from './consultations.service';
import { GoogleCalendar } from './google-calendar';

@Module({
  controllers: [ConsultationsController, ExpertConsultationsController, AdminConsultationsController, AdminConsultationCouponsController],
  providers: [ConsultationsService, ConsultationCouponsService, ConsultationJobs, GoogleCalendar],
  exports: [ConsultationsService],
})
export class ConsultationsModule {}
