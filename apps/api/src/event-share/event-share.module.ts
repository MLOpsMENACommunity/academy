import { Module } from '@nestjs/common';
import { EventShareController } from './event-share.controller';
import { EventShareService } from './event-share.service';

@Module({
  controllers: [EventShareController],
  providers: [EventShareService],
  exports: [EventShareService],
})
export class EventShareModule {}
