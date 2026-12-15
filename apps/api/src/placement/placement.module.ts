import { Module } from '@nestjs/common';
import { AdminPlacementController } from './admin-placement.controller';
import { PlacementBankService } from './placement-bank.service';
import { PlacementTestService } from './placement-test.service';
import { PlacementController } from './placement.controller';

/** Placement test: the question bank (Admin → Placement, ACADEMIC) and the test students take. */
@Module({
  controllers: [AdminPlacementController, PlacementController],
  providers: [PlacementBankService, PlacementTestService],
  exports: [PlacementBankService],
})
export class PlacementModule {}
