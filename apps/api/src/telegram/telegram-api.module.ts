import { Global, Module } from '@nestjs/common';
import { PaymentAlertsService } from './payment-alerts.service';
import { TELEGRAM_FETCH, TelegramApi } from './telegram-api';

/**
 * The Bot API client and the payment alerts, global so payments and consultations can send an
 * alert without importing the course-groups module.
 */
@Global()
@Module({
  providers: [{ provide: TELEGRAM_FETCH, useValue: ((input, init) => fetch(input, init)) satisfies typeof fetch }, TelegramApi, PaymentAlertsService],
  exports: [TelegramApi, PaymentAlertsService],
})
export class TelegramApiModule {}
