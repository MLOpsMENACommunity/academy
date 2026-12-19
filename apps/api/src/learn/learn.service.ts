import { ConflictException, ForbiddenException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { completedSessionsBy } from '../attendance/completed-sessions';
import {
  addWatched,
  CHECKPOINT_REACH_TOLERANCE_SEC,
  CHECKPOINT_RETRY_SLACK_SEC,
  rewatchFrom,
  WATCH_MAX_RATE,
  INTEGRITY_DEDUPE_SEC,
  type IntegrityEventInput,
  type CheckpointAnswerDto,
  type CheckpointAnswerInput,
  type LearnCheckpointDto,
  isReadingLesson,
  isRequiredLesson,
  isVideoLesson,
  minReadSeconds,
  readingMinutes,
  parseStoredRanges,
  watchedEnough,
  watchedPercent,
  type LessonCompletionInput,
  type LessonPositionInput,
  liveLinkVisible,
  resumeStart,
  recordingKind,
  sessionPhase,
  youtubeId,
  videoClip,
  clipLengthSec,
  type FeedbackDueDto,
  type FeedbackInput,
  type LearnAnnouncementDto,
  type LearnCourseDto,
  LEARN_ANNOUNCEMENTS_MAX,
  LEARN_PAGE_ANNOUNCEMENTS,
  type Material,
  type OutlineModule,
  type NextSessionDto,
  hasAdminPermission,
} from '@academy/shared';
import type { Course } from '@prisma/client';
import { CertificatesService } from '../certificates/certificates.service';
import { toLessonFile } from './admin-lesson-files.service';
import { CourseAccessService } from '../course-access/course-access.service';
import type { AuthUser } from '../common/decorators';
import { courseKey, SignedInCache } from '../common/signed-in-cache';
import { poolWhere } from '../games/game-pool';
import { StorageService } from '../storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { PointsService } from '../points/points.service';
import { reviewEligibility } from '../testimonials/eligibility';
import { SettingsService } from '../settings/settings.service';
import { buildIcs } from './ics';
import { courseSessionEvent } from './session-event';

/** A checkpoint's stored options ([{ label, correct }]); anything else reads as none. */
export function checkpointOptions(raw: unknown): { label: string; correct: boolean }[] {
  return Array.isArray(raw)
    ? raw.filter((o): o is { label: string; correct: boolean } => Boolean(o) && typeof o.label === 'string').map((o) => ({ label: o.label, correct: o.correct === true }))
    : [];
}

/** How long after a session the dashboard keeps asking for its rating. */
const FEEDBACK_DUE_DAYS = 14;

/**
 * Enrolled-student course content. Every method checks enrolment on the
 * server; session links never leave this service for anyone else (admins can
 * preview). Live links additionally stay hidden until shortly before a session.
 */
@Injectable()
export class LearnService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly points: PointsService,
    private readonly cache: SignedInCache,
    private readonly certificates: CertificatesService,
    private readonly courseAccess: CourseAccessService,
    private readonly storage: StorageService,
  ) {}

  /**
   * The course, if the user may see its content; throws otherwise. Admins may
   * preview (read) any course, but writes (progress, feedback, reminders)
   * require a real enrolment so admin clicks never look like student data.
   */
  private async access(user: AuthUser, slug: string, mode: 'read' | 'write' = 'read'): Promise<Course> {
    return (await this.accessWithEnrolment(user, slug, mode)).course;
  }

  /** access(), plus the enrolment it checked (null for an admin previewing a course they aren't in). */
  private async accessWithEnrolment(
    user: AuthUser,
    slug: string,
    mode: 'read' | 'write' = 'read',
  ): Promise<{ course: Course; enrollment: { driveAccessGranted: boolean } | null }> {
    // Reads take the course from the signed-in cache (any write empties it); writes ask the database.
    const load = () => this.prisma.course.findUnique({ where: { slug } });
    const course = mode === 'read' ? await this.cache.get(courseKey(slug), load) : await load();
    if (!course) throw new NotFoundException('Course not found');
    const enrollment = await this.prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { driveAccessGranted: true },
    });
    // The academic preset previews (reads) any course; other admins only as enrolled students.
    if (!enrollment && !(mode === 'read' && hasAdminPermission(user, ['ACADEMIC']))) {
      throw new ForbiddenException({ code: 'NOT_ENROLLED', message: 'You are not enrolled in this course' });
    }
    return { course, enrollment };
  }

  async course(user: AuthUser, slug: string, now = new Date()): Promise<LearnCourseDto> {
    const { course, enrollment } = await this.accessWithEnrolment(user, slug);
    const [sessions, feedback, pref, profile, s, announcements, attendance, watches, canModerateQA, checkpoints, readings, gameQuestions] = await Promise.all([
      this.prisma.courseSession.findMany({
        where: { courseId: course.id },
        orderBy: { order: 'asc' },
        include: { files: { orderBy: [{ order: 'asc' }, { createdAt: 'asc' }], select: { id: true, labelEn: true, labelAr: true, fileName: true, size: true } } },
      }),
      this.prisma.sessionFeedback.findMany({ where: { userId: user.id, courseId: course.id } }),
      this.prisma.reminderPreference.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } } }),
      this.prisma.profile.findUnique({ where: { userId: user.id }, select: { googleEmail: true } }),
      this.settings.get(),
      this.announcementsOf(user, course.id, LEARN_PAGE_ANNOUNCEMENTS),
      // Their own attendance only (from the Meet file or set by the team).
      this.prisma.sessionAttendance.findMany({ where: { userId: user.id, session: { courseId: course.id } }, select: { sessionId: true, status: true, minutes: true, percent: true } }),
      // Where they stopped in each video ("Continue at 42:10"), newest first: one read for the course.
      this.prisma.lessonWatch.findMany({
        where: { userId: user.id, session: { courseId: course.id } },
        select: { sessionId: true, positionSec: true, durationSec: true, watchedSec: true, maxReachedSec: true },
        orderBy: { updatedAt: 'desc' },
      }),
      this.courseAccess.can(user, course.id, 'ANSWER_QUESTIONS'),
      // Self-paced: the questions that pause each video, with this student's right answers.
      course.selfPaced
        ? this.prisma.lessonCheckpoint.findMany({
            where: { session: { courseId: course.id } },
            orderBy: [{ sessionId: 'asc' }, { atSec: 'asc' }],
            select: { id: true, sessionId: true, atSec: true, prompt: true, options: true, answers: { where: { userId: user.id, correctAt: { not: null } }, select: { userId: true } } },
          })
        : Promise.resolve([]),
      // Self-paced reading lessons: when this student first opened each one.
      course.selfPaced
        ? this.prisma.lessonReading.findMany({ where: { userId: user.id, session: { courseId: course.id } }, select: { sessionId: true, openedAt: true } })
        : Promise.resolve([]),
      // Whether the Quiz games card shows.
      this.prisma.quizQuestion.count({ where: poolWhere(course.id) }),
    ]);
    const openedAt = new Map(readings.map((r) => [r.sessionId, r.openedAt.toISOString()]));
    const checkpointsBySession = new Map<string, LearnCheckpointDto[]>();
    for (const c of checkpoints) {
      const list = checkpointsBySession.get(c.sessionId) ?? [];
      list.push({ id: c.id, atSec: c.atSec, prompt: c.prompt, options: checkpointOptions(c.options).map((o) => o.label), answered: c.answers.length > 0 });
      checkpointsBySession.set(c.sessionId, list);
    }
    const attended = new Map(attendance.map((a) => [a.sessionId, { status: a.status, minutes: a.minutes, percent: a.percent }]));
    // Progress is attendance (Present or Partial), plus sessions marked done before that box was retired.
    const done = (await completedSessionsBy(this.prisma, course.id, [user.id])).get(user.id)!;
    const fbBySession = new Map(feedback.filter((f) => f.sessionId).map((f) => [f.sessionId!, f]));
    const courseFb = feedback.find((f) => !f.sessionId) ?? null;
    const reveal = s.liveLinkRevealMinutes;
    const isPaidDrive = course.type === 'PAID' && course.recordingsPlatform === 'GOOGLE_DRIVE';
    // Self-paced: completion comes from the lesson player, and optional videos don't count toward progress.
    const lessons = course.selfPaced
      ? await this.prisma.sessionProgress.findMany({ where: { userId: user.id, session: { courseId: course.id }, source: { not: null } }, select: { sessionId: true, source: true } })
      : [];
    const lessonSource = new Map(lessons.map((l) => [l.sessionId, l.source]));
    // Their own review, and whether they may write one (enrolled and finished the course).
    const [testimonial, eligibility] = enrollment
      ? await Promise.all([
          this.prisma.testimonial.findUnique({ where: { userId_courseId: { userId: user.id, courseId: course.id } }, select: { body: true, rating: true, status: true } }),
          reviewEligibility(this.prisma, user.id, course, now),
        ])
      : [null, null];
    const isDone = (id: string) => (course.selfPaced ? lessonSource.has(id) : done.has(id));
    // Only a self-paced lesson's completion restarts its video: a live session's attendance says
    // nothing about how much of the recording they have watched.
    const resumeOf = (w: (typeof watches)[number]) => resumeStart(w.positionSec, w.durationSec, course.selfPaced && lessonSource.has(w.sessionId));
    const watchBySession = new Map(watches.map((w) => [w.sessionId, w]));
    // Positions saved before stretches were tracked still let them seek up to where they were.
    const watchOf = (w: (typeof watches)[number] | undefined) =>
      w ? { percent: watchedPercent(w.watchedSec, w.durationSec), maxReachedSec: Math.max(w.maxReachedSec, w.positionSec) } : { percent: 0, maxReachedSec: 0 };
    const last = watches.find((w) => resumeOf(w) > 0) ?? null;
    const counted = course.selfPaced ? sessions.filter(isRequiredLesson) : sessions;
    const completed = counted.filter((x) => isDone(x.id)).length;
    // Hosted videos (paid self-paced courses only; free courses use YouTube): a signed link per lesson, for this page load only.
    const hostedUrls = new Map(
      course.selfPaced && course.type === 'PAID'
        ? await Promise.all(sessions.filter((x) => x.videoKey).map(async (x) => [x.id, await this.storage.videoUrl(x.videoKey!)] as const))
        : [],
    );

    return {
      slug: course.slug,
      titleEn: course.titleEn,
      titleAr: course.titleAr,
      type: course.type,
      selfPaced: course.selfPaced,
      canTrackProgress: Boolean(enrollment),
      gameQuestions,
      deliveryPlatform: course.deliveryPlatform,
      recordingsPlatform: course.recordingsPlatform,
      youtubePlaylistUrl: course.youtubePlaylistUrl,
      driveFolderUrl: isPaidDrive ? course.driveFolderUrl : null,
      googleEmail: profile?.googleEmail ?? null,
      driveAccessGranted: enrollment?.driveAccessGranted ?? false,
      liveLinkRevealMinutes: reveal,
      emailReminders: pref?.emailReminders ?? true,
      progress: { completed, total: counted.length, percent: counted.length ? Math.round((completed / counted.length) * 100) : 0 },
      courseFeedback: courseFb ? { rating: courseFb.rating, comment: courseFb.comment } : null,
      testimonial,
      canReview: eligibility?.canReview ?? false,
      announcements,
      lastWatched: last ? { sessionId: last.sessionId, positionSec: last.positionSec } : null,
      canModerateQA,
      modules: (course.outline as OutlineModule[]).map((m) => ({ titleEn: m.titleEn, titleAr: m.titleAr, week: m.week })),
      sessions: sessions.map((x) => {
        const hostedVideoUrl = hostedUrls.get(x.id) ?? null;
        const visible = hasAdminPermission(user, ['ACADEMIC']) || liveLinkVisible(x.startsAt, x.durationMin, reveal, now);
        const fb = fbBySession.get(x.id);
        return {
          id: x.id,
          order: x.order,
          titleEn: x.titleEn,
          titleAr: x.titleAr,
          descriptionEn: x.descriptionEn,
          descriptionAr: x.descriptionAr,
          startsAt: x.startsAt.toISOString(),
          durationMin: x.durationMin,
          // A self-paced lesson is available from the start, whatever date the row carries.
          phase: course.selfPaced ? 'ended' : sessionPhase(x.startsAt, x.durationMin, now),
          liveLinkAt: new Date(x.startsAt.getTime() - reveal * 60_000).toISOString(),
          liveUrl: visible ? x.liveUrl : null,
          recording: x.recordingUrl
            ? { url: x.recordingUrl, kind: recordingKind(x.recordingUrl), youtubeId: youtubeId(x.recordingUrl) }
            : null,
          clip: course.selfPaced ? videoClip(x) : null,
          hostedVideoUrl,
          materials: (x.materials as Material[] | null) ?? [],
          files: x.files.map(toLessonFile),
          assignmentUrl: x.assignmentUrl,
          completed: isDone(x.id),
          optional: x.optional,
          module: x.module,
          reading:
            course.selfPaced && isReadingLesson(x)
              ? {
                  textEn: x.readingEn!,
                  textAr: x.readingAr || x.readingEn!,
                  minutes: readingMinutes(x.readingEn!),
                  minSeconds: minReadSeconds(x.readingEn!),
                  openedAt: openedAt.get(x.id) ?? null,
                }
              : null,
          lessonCompletion: lessonSource.get(x.id) ?? null,
          attendance: attended.get(x.id) ?? null,
          myFeedback: fb ? { rating: fb.rating, comment: fb.comment } : null,
          resumeAt: watchBySession.has(x.id) ? resumeOf(watchBySession.get(x.id)!) : null,
          watch: course.selfPaced && isVideoLesson(x) ? watchOf(watchBySession.get(x.id)) : null,
          checkpoints: course.selfPaced && isVideoLesson(x) ? (checkpointsBySession.get(x.id) ?? []) : [],
        };
      }),
    };
  }

  /** The Announcements tab: every announcement of the course this student may read, newest first. */
  async announcements(user: AuthUser, slug: string): Promise<LearnAnnouncementDto[]> {
    const course = await this.access(user, slug);
    return this.announcementsOf(user, course.id, LEARN_ANNOUNCEMENTS_MAX);
  }

  /** Course-wide announcements to enrolled students, plus any sent to this student directly (ACADEMIC admins: all). */
  private async announcementsOf(user: AuthUser, courseId: string, take: number): Promise<LearnAnnouncementDto[]> {
    const rows = await this.prisma.announcement.findMany({
      where: {
        courseId,
        ...(hasAdminPermission(user, ['ACADEMIC']) ? {} : { OR: [{ statuses: { array_contains: ['ENROLLED'] } }, { recipients: { some: { userId: user.id } } }] }),
      },
      orderBy: { createdAt: 'desc' },
      take,
      select: { id: true, createdAt: true, subjectEn: true, subjectAr: true, bodyEn: true, bodyAr: true, fromName: true, fromNameAr: true },
    });
    return rows.map((a) => ({
      id: a.id,
      at: a.createdAt.toISOString(),
      subjectEn: a.subjectEn,
      subjectAr: a.subjectAr || a.subjectEn,
      bodyEn: a.bodyEn,
      bodyAr: a.bodyAr || a.bodyEn,
      fromEn: a.fromName,
      fromAr: a.fromName ? a.fromNameAr || a.fromName : null,
    }));
  }

  private async sessionOf(user: AuthUser, slug: string, sessionId: string, mode: 'read' | 'write' = 'read') {
    const course = await this.access(user, slug, mode);
    const session = await this.prisma.courseSession.findFirst({ where: { id: sessionId, courseId: course.id } });
    if (!session) throw new NotFoundException('Session not found');
    return { course, session };
  }

  /**
   * Retired: students no longer mark sessions done. Progress, the certificate's sessions rule and
   * "Finisher" follow attendance (the Meet file or the team's marks). Points already earned stay.
   */
  async setProgress(): Promise<never> {
    throw new GoneException({ code: 'PROGRESS_RETIRED', message: 'Sessions are counted from attendance now' });
  }

  /**
   * Self-paced lessons: completes one or undoes it. A lesson completes only once 95% of its video
   * has really been played (setPosition does that by itself); "mark as complete" is gone, so a
   * MANUAL completion is refused. Completions made before stay as they are.
   */
  async setLessonCompletion(user: AuthUser, slug: string, sessionId: string, input: LessonCompletionInput, now = new Date()): Promise<void> {
    const { course, session } = await this.sessionOf(user, slug, sessionId, 'write');
    if (course.selfPaced && isReadingLesson(session)) {
      await this.setReadingCompletion(course.id, user.id, session, input, now);
      return;
    }
    if (!course.selfPaced || !isVideoLesson(session)) {
      throw new ConflictException({ code: 'NOT_A_LESSON', message: 'This is not a video lesson of a self-paced course' });
    }
    if (!input.completed) {
      await this.prisma.sessionProgress.deleteMany({ where: { userId: user.id, sessionId: session.id, source: { not: null } } });
      return;
    }
    if (input.source !== 'WATCHED') {
      throw new ConflictException({ code: 'WATCH_REQUIRED', message: 'Watch the video to complete this lesson' });
    }
    const watch = await this.prisma.lessonWatch.findUnique({
      where: { userId_sessionId: { userId: user.id, sessionId: session.id } },
      select: { watchedSec: true, durationSec: true },
    });
    if (!watch || !watchedEnough(watch.watchedSec, watch.durationSec)) {
      throw new ConflictException({ code: 'NOT_WATCHED_ENOUGH', message: 'Watch at least 95% of the video to complete this lesson' });
    }
    if ((await this.checkpointsLeft(user.id, session.id)) > 0) {
      throw new ConflictException({ code: 'CHECKPOINTS_LEFT', message: "Answer the video's questions to complete this lesson" });
    }
    await this.completeLesson(course.id, user.id, session.id);
  }

  /**
   * After an admin removes or replaces a lesson's questions: completes it for every student who
   * had already watched enough and now has no question left (they were waiting only on those).
   */
  async completeWaitingLessons(courseId: string, sessionIds: string[]): Promise<void> {
    if (!sessionIds.length) return;
    const watches = await this.prisma.lessonWatch.findMany({
      where: { sessionId: { in: sessionIds }, session: { courseId, course: { selfPaced: true } } },
      select: { userId: true, sessionId: true, watchedSec: true, durationSec: true },
    });
    for (const w of watches) {
      if (!watchedEnough(w.watchedSec, w.durationSec)) continue;
      if ((await this.checkpointsLeft(w.userId, w.sessionId)) > 0) continue;
      await this.completeLesson(courseId, w.userId, w.sessionId);
    }
  }

  /** The lesson's video questions this student hasn't answered correctly yet. */
  private async checkpointsLeft(userId: string, sessionId: string): Promise<number> {
    return this.prisma.lessonCheckpoint.count({ where: { sessionId, answers: { none: { userId, correctAt: { not: null } } } } });
  }

  /**
   * A possible-cheating signal from a proctored self-paced lesson (integrity.ts), for the course
   * team. The same signal for the same lesson within INTEGRITY_DEDUPE_SEC counts once.
   */
  async recordIntegrity(user: AuthUser, slug: string, input: IntegrityEventInput, now = new Date()): Promise<void> {
    const { course, session } = await this.sessionOf(user, slug, input.sessionId, 'write');
    if (!course.selfPaced) return;
    const recent = await this.prisma.integrityEvent.findFirst({
      where: { userId: user.id, sessionId: session.id, kind: input.kind, createdAt: { gt: new Date(now.getTime() - INTEGRITY_DEDUPE_SEC * 1000) } },
      select: { id: true },
    });
    if (recent) return;
    await this.prisma.integrityEvent.create({ data: { userId: user.id, courseId: course.id, sessionId: session.id, kind: input.kind, createdAt: now } });
  }

  /**
   * A self-paced lesson's video question: the student picked `option` (in the order shown). It is
   * accepted only once they have really played up to the question (maxReachedSec, worked out from
   * the stretches played, give or take the time between two saves; the position the player
   * reports doesn't count). A wrong pick is counted and the player sends them back to rewatch:
   * the next try is refused until that stretch could have been played at the top speed. The first
   * right one ends it, and completes the lesson when the video was watched enough and nothing
   * else is left.
   */
  async answerCheckpoint(user: AuthUser, slug: string, checkpointId: string, input: CheckpointAnswerInput, now = new Date()): Promise<CheckpointAnswerDto> {
    const course = await this.access(user, slug, 'write');
    const cp = await this.prisma.lessonCheckpoint.findFirst({
      where: { id: checkpointId, session: { courseId: course.id } },
      select: { id: true, sessionId: true, atSec: true, options: true, explanation: true },
    });
    if (!course.selfPaced || !cp) throw new NotFoundException('Question not found');
    const options = checkpointOptions(cp.options);
    if (input.option >= options.length) throw new ConflictException({ code: 'BAD_OPTION', message: 'That option does not exist' });
    const watch = await this.prisma.lessonWatch.findUnique({
      where: { userId_sessionId: { userId: user.id, sessionId: cp.sessionId } },
      select: { maxReachedSec: true, watchedSec: true, durationSec: true },
    });
    if ((watch?.maxReachedSec ?? 0) + CHECKPOINT_REACH_TOLERANCE_SEC < cp.atSec) {
      throw new ConflictException({ code: 'NOT_REACHED', message: 'Watch the video up to this question first' });
    }
    const key = { userId_checkpointId: { userId: user.id, checkpointId: cp.id } };
    const prior = await this.prisma.lessonCheckpointAnswer.findUnique({ where: key, select: { correctAt: true, wrong: true, updatedAt: true } });
    if (prior && !prior.correctAt && prior.wrong > 0) {
      const others = await this.prisma.lessonCheckpoint.findMany({ where: { sessionId: cp.sessionId }, select: { atSec: true } });
      const rewatchSec = (cp.atSec - rewatchFrom(cp.atSec, others.map((o) => o.atSec))) / WATCH_MAX_RATE;
      if (now.getTime() - prior.updatedAt.getTime() < (rewatchSec - CHECKPOINT_RETRY_SLACK_SEC) * 1000) {
        throw new ConflictException({ code: 'REWATCH_FIRST', message: 'Rewatch that part of the video before answering again' });
      }
    }
    const correct = options[input.option]!.correct;
    if (!prior?.correctAt) {
      const record = () =>
        this.prisma.lessonCheckpointAnswer.upsert({
          where: key,
          update: correct ? { correctAt: now } : { wrong: { increment: 1 } },
          create: { userId: user.id, checkpointId: cp.id, ...(correct ? { correctAt: now } : { wrong: 1 }) },
        });
      // Two first answers at once (two tabs, a retry) can both try to create the row: the second
      // one then becomes an update.
      await record().catch((e: unknown) => {
        if ((e as { code?: string }).code === 'P2002') return record();
        throw e;
      });
    }
    let lessonCompleted = false;
    if (correct && watch && watchedEnough(watch.watchedSec, watch.durationSec) && (await this.checkpointsLeft(user.id, cp.sessionId)) === 0) {
      await this.completeLesson(course.id, user.id, cp.sessionId);
      lessonCompleted = true;
    }
    return { correct, explanation: correct ? cp.explanation : null, lessonCompleted };
  }

  /** Marks a lesson WATCHED or READ (once) and issues the certificate if that was the last thing missing. */
  private async completeLesson(courseId: string, userId: string, sessionId: string, source: 'WATCHED' | 'READ' = 'WATCHED'): Promise<void> {
    const key = { userId_sessionId: { userId, sessionId } };
    const existing = await this.prisma.sessionProgress.findUnique({ where: key, select: { source: true } });
    if (existing?.source === source) return;
    await this.prisma.sessionProgress.upsert({ where: key, update: { source }, create: { userId, sessionId, source } });
    await this.certificates.issueIfEarned(courseId, userId);
  }

  /**
   * Self-paced reading lessons: the student opened the text. The first opening is kept: the lesson
   * can be completed once minReadSeconds have passed since then. Returns that time and the server's
   * clock, so the page counts down by the server's time, not the device's.
   */
  async openReading(user: AuthUser, slug: string, sessionId: string): Promise<{ openedAt: string; now: string }> {
    const { course, session } = await this.sessionOf(user, slug, sessionId, 'write');
    if (!course.selfPaced || !isReadingLesson(session)) {
      throw new ConflictException({ code: 'NOT_A_READING', message: 'This is not a reading lesson of a self-paced course' });
    }
    const key = { userId_sessionId: { userId: user.id, sessionId: session.id } };
    const row = await this.prisma.lessonReading.upsert({ where: key, update: {}, create: { userId: user.id, sessionId: session.id }, select: { openedAt: true } });
    return { openedAt: row.openedAt.toISOString(), now: new Date().toISOString() };
  }

  /** A short-lived link that downloads one of a lesson's files (enrolled students; admins previewing). */
  async lessonFileUrl(user: AuthUser, slug: string, sessionId: string, fileId: string): Promise<{ url: string }> {
    const { session } = await this.sessionOf(user, slug, sessionId);
    const file = await this.prisma.lessonFile.findFirst({ where: { id: fileId, sessionId: session.id }, select: { key: true, fileName: true } });
    if (!file) throw new NotFoundException('File not found');
    return { url: await this.storage.lessonFileUrl(file.key, file.fileName) };
  }

  /** A reading lesson completes (READ) only once it has been open for minReadSeconds of its text. */
  private async setReadingCompletion(
    courseId: string,
    userId: string,
    session: { id: string; readingEn: string | null },
    input: LessonCompletionInput,
    now: Date,
  ): Promise<void> {
    if (!input.completed) {
      await this.prisma.sessionProgress.deleteMany({ where: { userId, sessionId: session.id, source: { not: null } } });
      return;
    }
    if (input.source !== 'READ') {
      throw new ConflictException({ code: 'READ_REQUIRED', message: 'Read the lesson to complete it' });
    }
    const opened = await this.prisma.lessonReading.findUnique({ where: { userId_sessionId: { userId, sessionId: session.id } }, select: { openedAt: true } });
    const needMs = minReadSeconds(session.readingEn ?? '') * 1000;
    if (!opened || now.getTime() - opened.openedAt.getTime() < needMs) {
      throw new ConflictException({ code: 'READ_TOO_FAST', message: 'Take the time to read the lesson before completing it' });
    }
    await this.completeLesson(courseId, userId, session.id, 'READ');
  }

  /**
   * Where the student stopped in a session's video (saved by the player every ~15 s while playing,
   * on pause and on leaving the page). In a self-paced course the save also carries the stretches
   * played since the last one: they are added to what is stored (no faster than 2x the time that
   * passed, see addWatched), and the lesson completes once 95% of the video has been played.
   */
  async setPosition(user: AuthUser, slug: string, sessionId: string, input: LessonPositionInput, now = new Date()): Promise<void> {
    const { course, session } = await this.sessionOf(user, slug, sessionId, 'write');
    if (!isVideoLesson(session)) {
      throw new ConflictException({ code: 'NO_VIDEO', message: 'This session has no video to resume' });
    }
    const key = { userId_sessionId: { userId: user.id, sessionId: session.id } };
    const existing = await this.prisma.lessonWatch.findUnique({
      where: key,
      select: { durationSec: true, watchedRanges: true, watchedSec: true, updatedAt: true },
    });
    // A video part with an end has the part's length, whatever the player says (the student's
    // seconds count from the part's start). Otherwise the length never shrinks: a smaller one
    // reported later can't make 95% easier to reach.
    const clip = course.selfPaced ? videoClip(session) : null;
    const clipSec = clip ? clipLengthSec(clip) : null;
    const durationSec = clipSec ?? (Math.max(existing?.durationSec ?? 0, input.durationSec ?? 0) || null);
    const data: { positionSec: number; durationSec: number | null; watchedRanges?: [number, number][]; watchedSec?: number; maxReachedSec?: number } = {
      positionSec: input.positionSec,
      durationSec,
    };
    let watchedSec = existing?.watchedSec ?? 0;
    if (course.selfPaced && input.watched?.length) {
      const elapsedSec = existing ? (now.getTime() - existing.updatedAt.getTime()) / 1000 : null;
      const w = addWatched(parseStoredRanges(existing?.watchedRanges), input.watched, durationSec, elapsedSec);
      Object.assign(data, { watchedRanges: w.ranges, watchedSec: w.watchedSec, maxReachedSec: w.maxReachedSec });
      watchedSec = w.watchedSec;
    }
    await this.prisma.lessonWatch.upsert({ where: key, update: data, create: { ...data, userId: user.id, sessionId: session.id } });
    if (course.selfPaced && watchedEnough(watchedSec, durationSec) && (await this.checkpointsLeft(user.id, session.id)) === 0) {
      await this.completeLesson(course.id, user.id, session.id);
    }
  }

  async setFeedback(user: AuthUser, slug: string, input: FeedbackInput, now = new Date()): Promise<void> {
    const course = await this.access(user, slug, 'write');
    let sessionId: string | null = null;
    if (!input.sessionId) {
      // End-of-course feedback opens once the last session has started.
      const last = await this.prisma.courseSession.findFirst({ where: { courseId: course.id }, orderBy: { startsAt: 'desc' } });
      if (!course.selfPaced && last && last.startsAt > now) {
        throw new ForbiddenException({ code: 'NOT_STARTED', message: 'Course feedback opens at the last session' });
      }
    }
    if (input.sessionId) {
      const { session } = await this.sessionOf(user, slug, input.sessionId, 'write');
      if (!course.selfPaced && session.startsAt > now) {
        throw new ForbiddenException({ code: 'NOT_STARTED', message: 'Feedback opens once the session has started' });
      }
      sessionId = session.id;
    }
    const data = { rating: input.rating, comment: input.comment ?? null };
    const scopeKey = sessionId ?? 'course';
    // One row per student per session (or per course): an atomic upsert, safe under double-submits.
    await this.prisma.sessionFeedback.upsert({
      where: { userId_courseId_scopeKey: { userId: user.id, courseId: course.id, scopeKey } },
      update: data,
      create: { ...data, userId: user.id, courseId: course.id, sessionId, scopeKey },
    });
  }

  async setReminders(user: AuthUser, slug: string, emailReminders: boolean): Promise<void> {
    const course = await this.access(user, slug, 'write');
    await this.prisma.reminderPreference.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: { emailReminders },
      create: { userId: user.id, courseId: course.id, emailReminders },
    });
  }

  async ics(user: AuthUser, slug: string, webUrl: string, sessionId?: string): Promise<{ filename: string; body: string }> {
    const course = await this.access(user, slug);
    const sessions = await this.prisma.courseSession.findMany({
      where: { courseId: course.id, ...(sessionId ? { id: sessionId } : {}) },
      orderBy: { order: 'asc' },
    });
    if (sessionId && !sessions.length) throw new NotFoundException('Session not found');
    const locale = (await this.prisma.user.findUnique({ where: { id: user.id }, select: { locale: true } }))?.locale ?? 'en';
    const body = buildIcs(
      locale === 'ar' ? course.titleAr : course.titleEn,
      sessions.map((x) => courseSessionEvent(x, course, locale, webUrl)),
    );
    return { filename: `${course.slug}${sessionId ? `-session-${sessions[0]!.order}` : ''}.ics`, body };
  }

  /**
   * "Rate your last session" on the dashboard, computed on page load (no job): per course,
   * the latest session that ended in the last 14 days and isn't rated yet. Courses that are
   * Open, Closed or Completed, like the feedback emails. At most 3 courses.
   */
  async feedbackDue(userId: string, now = new Date()): Promise<FeedbackDueDto[]> {
    const rows = await this.prisma.courseSession.findMany({
      where: {
        startsAt: { gte: new Date(now.getTime() - FEEDBACK_DUE_DAYS * 86_400_000 - 10 * 3600_000), lte: now },
        course: { status: { in: ['OPEN', 'CLOSED', 'COMPLETED'] }, enrollments: { some: { userId } } },
      },
      select: {
        id: true,
        courseId: true,
        order: true,
        titleEn: true,
        titleAr: true,
        startsAt: true,
        durationMin: true,
        feedback: { where: { userId }, select: { id: true } },
        course: { select: { slug: true, titleEn: true, titleAr: true } },
      },
      orderBy: { startsAt: 'desc' },
      take: 60,
    });
    const ended = (r: (typeof rows)[number]) => r.startsAt.getTime() + r.durationMin * 60_000;
    const from = now.getTime() - FEEDBACK_DUE_DAYS * 86_400_000;
    const picked = new Map<string, (typeof rows)[number]>();
    for (const r of rows) {
      if (picked.has(r.courseId) || r.feedback.length || ended(r) > now.getTime() || ended(r) < from) continue;
      picked.set(r.courseId, r);
    }
    if (!picked.size) return [];
    const courseIds = [...picked.keys()];
    const [lasts, rated] = await Promise.all([
      this.prisma.courseSession.groupBy({ by: ['courseId'], where: { courseId: { in: courseIds } }, _max: { startsAt: true } }),
      this.prisma.sessionFeedback.findMany({ where: { userId, courseId: { in: courseIds }, scopeKey: 'course' }, select: { courseId: true } }),
    ]);
    const lastStart = new Map(lasts.map((g) => [g.courseId, g._max.startsAt?.getTime()]));
    const courseRated = new Set(rated.map((r) => r.courseId));
    return [...picked.values()].slice(0, 3).map((r) => ({
      courseSlug: r.course.slug,
      courseTitleEn: r.course.titleEn,
      courseTitleAr: r.course.titleAr,
      sessionId: r.id,
      order: r.order,
      titleEn: r.titleEn,
      titleAr: r.titleAr,
      startsAt: r.startsAt.toISOString(),
      courseFeedbackDue: lastStart.get(r.courseId) === r.startsAt.getTime() && !courseRated.has(r.courseId),
    }));
  }

  /** Upcoming sessions across the user's enrolments (for "what's next" on the dashboard). */
  async nextSessions(userId: string, now = new Date()): Promise<NextSessionDto[]> {
    const rows = await this.prisma.courseSession.findMany({
      where: {
        // Sessions can run up to 10 h; ended ones are filtered below.
        startsAt: { gte: new Date(now.getTime() - 10 * 3600_000) },
        course: { status: { in: ['OPEN', 'CLOSED'] }, enrollments: { some: { userId } } },
      },
      include: { course: { select: { slug: true, titleEn: true, titleAr: true } } },
      orderBy: { startsAt: 'asc' },
      take: 30,
    });
    return rows
      .filter((r) => r.startsAt.getTime() + r.durationMin * 60_000 > now.getTime())
      .slice(0, 5)
      .map((r) => ({
        courseSlug: r.course.slug,
        courseTitleEn: r.course.titleEn,
        courseTitleAr: r.course.titleAr,
        sessionId: r.id,
        titleEn: r.titleEn,
        titleAr: r.titleAr,
        startsAt: r.startsAt.toISOString(),
        durationMin: r.durationMin,
      }));
  }
}
