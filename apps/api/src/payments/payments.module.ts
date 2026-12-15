import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module';
import { CardPaymentsController } from './card-payments.controller';
import { CardPaymentsService } from './card-payments.service';
import { AdminCouponsController, AdminSiteCouponsController, MyCouponController } from './coupons.controller';
import { CouponsService } from './coupons.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { XpayClient } from './xpay.client';

@Module({
  imports: [ApplicationsModule],
  controllers: [PaymentsController, CardPaymentsController, MyCouponController, AdminCouponsController, AdminSiteCouponsController],
  providers: [PaymentsService, CardPaymentsService, CouponsService, XpayClient],
  exports: [PaymentsService],
})
export class PaymentsModule {}
