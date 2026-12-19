import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { SentryModule } from '@sentry/nestjs/setup';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AdminTeamModule } from './admin-team/admin-team.module';
import { ArchiveModule } from './archive/archive.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { TestimonialsModule } from './testimonials/testimonials.module';
import { StudyPlanModule } from './study-plan/study-plan.module';
import { ApplicationsModule } from './applications/applications.module';
import { AttendanceModule } from './attendance/attendance.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { BotModule } from './bot/bot.module';
import { AuthGuard } from './common/auth.guard';
import { ApiExceptionFilter } from './common/exception.filter';
import { PublicCacheInterceptor } from './common/public-cache';
import { SignedInCacheInterceptor } from './common/signed-in-cache';
import { PublicDataModule } from './common/public-data';
import { CalendarModule } from './calendar/calendar.module';
import { CertificatesModule } from './certificates/certificates.module';
import { AppThrottlerGuard } from './common/throttler.guard';
import { ConfigModule } from './config/config.module';
import { CourseAccessModule } from './course-access/course-access.module';
import { CourseStaffModule } from './course-staff/course-staff.module';
import { CoursesModule } from './courses/courses.module';
import { EmailModule } from './email/email.module';
import { FunnelModule } from './funnel/funnel.module';
import { SiteAnalyticsModule } from './site-analytics/site-analytics.module';
import { TeamPaymentsModule } from './team-payments/team-payments.module';
import { HealthController } from './health/health.controller';
import { InvitesModule } from './invites/invites.module';
import { JobsModule } from './jobs/jobs.module';
import { EventsModule } from './events/events.module';
import { EventShareModule } from './event-share/event-share.module';
import { EventCertificatesModule } from './event-certificates/event-certificates.module';
import { CommunityEventsModule } from './community-events/community-events.module';
import { LearnModule } from './learn/learn.module';
import { ConsultationsModule } from './consultations/consultations.module';
import { MediaModule } from './media/media.module';
import { NotificationsModule } from './notifications/notifications.module';
import { OutboxModule } from './outbox/outbox.module';
import { PaymentsModule } from './payments/payments.module';
import { AutomationModule } from './automation/automation.module';
import { DriveModule } from './drive/drive.module';
import { PointsModule } from './points/points.module';
import { ChallengesModule } from './challenges/challenges.module';
import { GamesModule } from './games/games.module';
import { PublicProfilesModule } from './public-profiles/public-profiles.module';
import { ReviewModule } from './review/review.module';
import { ShareCardsModule } from './share-cards/share-cards.module';
import { PlacementModule } from './placement/placement.module';
import { PrismaModule } from './prisma/prisma.module';
import { QaModule } from './qa/qa.module';
import { SettingsModule } from './settings/settings.module';
import { SpeakerAnnouncementsModule } from './speaker-announcements/speaker-announcements.module';
import { SpeakerAccountsModule } from './speaker-accounts/speaker-accounts.module';
import { SpeakerPortalModule } from './speaker-portal/speaker-portal.module';
import { StorageModule } from './storage/storage.module';
import { TeachingModule } from './teaching/teaching.module';
import { TelegramModule } from './telegram/telegram.module';
import { UsersModule } from './users/users.module';
import { WaitlistModule } from './waitlist/waitlist.module';

@Module({
  imports: [
    SentryModule.forRoot(),
    ConfigModule,
    PrismaModule,
    PublicDataModule,
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    AuditModule,
    CourseAccessModule,
    CourseStaffModule,
    EmailModule,
    OutboxModule,
    StorageModule,
    FunnelModule,
    SiteAnalyticsModule,
    TeamPaymentsModule,
    NotificationsModule,
    SettingsModule,
    AuthModule,
    UsersModule,
    CalendarModule,
    CoursesModule,
    WaitlistModule,
    ArchiveModule,
    ApplicationsModule,
    InvitesModule,
    PaymentsModule,
    AutomationModule,
    DriveModule,
    LearnModule,
    AssessmentsModule,
    TestimonialsModule,
    QaModule,
    StudyPlanModule,
    PointsModule,
    ChallengesModule,
    GamesModule,
    ShareCardsModule,
    ReviewModule,
    PublicProfilesModule,
    PlacementModule,
    BotModule,
    AttendanceModule,
    CertificatesModule,
    EventsModule,
    EventShareModule,
    EventCertificatesModule,
    CommunityEventsModule,
    SpeakerPortalModule,
    SpeakerAccountsModule,
    SpeakerAnnouncementsModule,
    TeachingModule,
    AdminModule,
    AdminTeamModule,
    MediaModule,
    ConsultationsModule,
    TelegramModule,
    JobsModule,
  ],
  controllers: [HealthController],
  // Order matters: AuthGuard first (sets req.user), then the throttler keys by user or IP.
  // Default 300/min; auth, uploads and account changes set stricter limits.
  providers: [
    // Reports unexpected (non-HTTP) errors to Sentry when SENTRY_DSN is set (a no-op otherwise),
    // and answers framework errors (unknown route, throttling, bad JSON) with generic messages.
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    // Public catalog reads: edge-cacheable headers for anonymous visitors, a short in-process
    // cache, and invalidation on admin writes (common/public-cache.ts; the cache and the
    // revalidator come from PublicDataModule, so services can report other public changes).
    { provide: APP_INTERCEPTOR, useClass: PublicCacheInterceptor },
    // Signed-in reads (AuthGuard's account check, courses by address): emptied by every write.
    { provide: APP_INTERCEPTOR, useClass: SignedInCacheInterceptor },
  ],
})
export class AppModule {}
