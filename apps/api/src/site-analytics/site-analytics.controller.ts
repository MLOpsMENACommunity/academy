import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  siteAnalyticsQuerySchema,
  siteCollectSchema,
  siteHeatmapQuerySchema,
  sitePeopleQuerySchema,
  type SiteCollectInput,
  type SiteHeatmapQuery,
  type SitePeopleQuery,
} from '@academy/shared';
import { AdminCan, Public, Roles, type AuthedRequest } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { SiteAnalyticsService } from './site-analytics.service';

/** Page views, time, scroll and clicks from the browser (first-party; rules in @academy/shared site-analytics.ts). */
@ApiTags('site-analytics')
@Controller('analytics')
export class SiteAnalyticsCollectController {
  constructor(private readonly analytics: SiteAnalyticsService) {}

  @Public()
  @Post('collect')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async collect(@Body(new ZodPipe(siteCollectSchema)) body: SiteCollectInput, @Req() req: AuthedRequest): Promise<void> {
    // Staff browsing the site are not visitors.
    if (req.user?.role === 'ADMIN') return;
    const country = String(req.headers['cf-ipcountry'] ?? '').toUpperCase();
    await this.analytics.collect(body, {
      userId: req.user?.id ?? null,
      userAgent: req.headers['user-agent'],
      country: /^[A-Z]{2}$/.test(country) && country !== 'XX' && country !== 'T1' ? country : null,
    });
  }
}

/** Admin → Analytics: only the ANALYTICS account (SUPER does not include it). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ANALYTICS')
@Controller('admin/analytics')
export class SiteAnalyticsAdminController {
  constructor(private readonly analytics: SiteAnalyticsService) {}

  @Get('overview')
  overview(@Query(new ZodPipe(siteAnalyticsQuerySchema)) q: { days: number }) {
    return this.analytics.overview(q.days);
  }

  @Get('courses')
  courses(@Query(new ZodPipe(siteAnalyticsQuerySchema)) q: { days: number }) {
    return this.analytics.courses(q.days);
  }

  @Get('people')
  people(@Query(new ZodPipe(sitePeopleQuerySchema)) q: SitePeopleQuery) {
    return this.analytics.people(q);
  }

  @Get('people/:id')
  journey(@Param('id') id: string) {
    return this.analytics.journey(id);
  }

  @Get('heatmap')
  heatmap(@Query(new ZodPipe(siteHeatmapQuerySchema)) q: SiteHeatmapQuery) {
    return this.analytics.heatmap(q);
  }
}
