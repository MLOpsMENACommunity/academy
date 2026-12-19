import { Injectable, Module, type OnApplicationBootstrap } from '@nestjs/common';
import { ScheduledJob, type ScheduledJobRunner } from '../jobs/jobs-registry';
import { TelegramApiModule } from './telegram-api.module';
import { AdminTelegramController, LearnTelegramController, MeTelegramController, TelegramWebhookController } from './telegram.controller';
import { TelegramService } from './telegram.service';

/** Hourly: lets in people whose join request waited for them to enrol or connect. */
@Injectable()
@ScheduledJob('telegramJoinRequestsApproved')
export class TelegramJobs implements ScheduledJobRunner, OnApplicationBootstrap {
  constructor(private readonly telegram: TelegramService) {}

  run(now = new Date()): Promise<number> {
    return this.telegram.sweep(now);
  }

  /** Points Telegram at the webhook on every start, in the background: never delays or fails the boot. */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test') return;
    void this.telegram.registerWebhook();
  }
}

@Module({
  imports: [TelegramApiModule],
  controllers: [TelegramWebhookController, MeTelegramController, LearnTelegramController, AdminTelegramController],
  providers: [TelegramService, TelegramJobs],
  exports: [TelegramService],
})
export class TelegramModule {}
