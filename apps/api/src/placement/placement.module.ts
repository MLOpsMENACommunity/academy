import { Module } from '@nestjs/common';
import { AdminPlacementController } from './admin-placement.controller';
import { PlacementBankService } from './placement-bank.service';

/** Placement test: the question bank (Admin → Placement, ACADEMIC). */
@Module({
  controllers: [AdminPlacementController],
  providers: [PlacementBankService],
  exports: [PlacementBankService],
})
export class PlacementModule {}
