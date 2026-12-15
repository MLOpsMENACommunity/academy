import { Module } from '@nestjs/common';
import { SiteAnalyticsAdminController, SiteAnalyticsCollectController } from './site-analytics.controller';
import { SiteAnalyticsService } from './site-analytics.service';

@Module({
  controllers: [SiteAnalyticsCollectController, SiteAnalyticsAdminController],
  providers: [SiteAnalyticsService],
  exports: [SiteAnalyticsService],
})
export class SiteAnalyticsModule {}
