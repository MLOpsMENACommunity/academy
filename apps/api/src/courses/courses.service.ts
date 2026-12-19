import { Injectable, NotFoundException } from '@nestjs/common';
import {
  canPreviewLesson,
  isReadingLesson,
  type LessonPreviewDto,
  courseAvailability,
  courseRating,
  type CourseRatingDto,
  matchesCatalog,
  SEAT_HOLDING_STATUSES,
  type CatalogQuery,
  type CourseDetailDto,
  type CourseSummaryDto,
  type MyCourseStatusDto,
  PUBLIC_COURSE_STATUSES,
  videoClip,
} from '@academy/shared';
import type { Prisma } from '@prisma/client';
import { CourseStaffService } from '../course-staff/course-staff.service';
import { PrismaService } from '../prisma/prisma.service';
import { NO_SEATS, toCourseDetail, toCourseSummary, type SeatCount } from './course.mapper';
import { PUBLIC_LISTING, viewerEmail, visibleToWhere } from './course-visibility';

/** Rows of accounts that aren't deleted: a deleted account holds no seat and isn't enrolled any more. */
const LIVE_ACCOUNT = { user: { deletedAt: null } } satisfies Prisma.ApplicationWhereInput & Prisma.EnrollmentWhereInput;

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly staff: CourseStaffService,
  ) {}

  /**
   * Per course: seats held (shortlisted through enrolled) and active enrolments. A deleted
   * account holds no seat and isn't counted as enrolled (the same rule as the workflow's seat
   * check). Only numbers: the public pages never learn who.
   */
  async seatCounts(courseIds: string[], tx: Prisma.TransactionClient = this.prisma): Promise<Map<string, SeatCount>> {
    if (!courseIds.length) return new Map();
    const [taken, enrolled] = await Promise.all([
      tx.application.groupBy({
        by: ['courseId'],
        where: { courseId: { in: courseIds }, status: { in: [...SEAT_HOLDING_STATUSES] }, ...LIVE_ACCOUNT },
        _count: { _all: true },
      }),
      tx.enrollment.groupBy({
        by: ['courseId'],
        where: { courseId: { in: courseIds }, ...LIVE_ACCOUNT },
        _count: { _all: true },
      }),
    ]);
    const out = new Map<string, SeatCount>(courseIds.map((id) => [id, { ...NO_SEATS }]));
    for (const r of taken) out.get(r.courseId)!.taken = r._count._all;
    for (const r of enrolled) out.get(r.courseId)!.enrolled = r._count._all;
    return out;
  }

  /**
   * Per course: the public rating from APPROVED ratings only (pending, rejected and private session
   * feedback never count), in one query for any number of courses. Null below RATING_MIN_TO_SHOW.
   */
  async ratings(courseIds: string[]): Promise<Map<string, CourseRatingDto | null>> {
    if (!courseIds.length) return new Map();
    const rows = await this.prisma.testimonial.groupBy({
      by: ['courseId'],
      where: { courseId: { in: courseIds }, status: 'APPROVED', rating: { not: null }, user: { deletedAt: null } },
      _count: { rating: true },
      _sum: { rating: true },
    });
    return new Map(rows.map((r) => [r.courseId, courseRating(r._count.rating, r._sum.rating ?? 0)]));
  }

  async listPublic(q: CatalogQuery): Promise<CourseSummaryDto[]> {
    // The catalog is a few dozen courses: filter in memory with the same matcher as the static
    // catalog page (English/Arabic include bilingual courses; "Paid" means a price is set).
    const courses = await this.prisma.course.findMany({
      // Private courses never appear in the catalog (it is the same for everyone and cached).
      where: { status: { in: [...PUBLIC_COURSE_STATUSES] }, ...PUBLIC_LISTING },
      include: { instructors: { include: { instructor: true } } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'desc' }],
    });
    const now = new Date();
    const matching = courses.filter((c) =>
      matchesCatalog({ ...c, availability: courseAvailability(c, now) }, q),
    );
    const ids = matching.map((c) => c.id);
    const [seats, ratings] = await Promise.all([this.seatCounts(ids), this.ratings(ids)]);
    return (
      matching
        .map((c) => toCourseSummary(c, seats.get(c.id) ?? NO_SEATS, now, ratings.get(c.id) ?? null))
        // Open courses first, then upcoming, then closed.
        .sort(
          (a, b) =>
            ['OPEN', 'UPCOMING', 'CLOSED'].indexOf(a.availability) -
            ['OPEN', 'UPCOMING', 'CLOSED'].indexOf(b.availability),
        )
    );
  }

  /**
   * A course page's data. A private course is a 404 unless the viewer's confirmed email is on
   * its list; `private` tells the controller to mark the answer never cacheable.
   */
  async getPublic(slug: string, userId?: string | null): Promise<{ course: CourseDetailDto; private: boolean }> {
    const email = await viewerEmail(this.prisma, userId);
    const course = await this.prisma.course.findFirst({
      where: { slug, status: { in: [...PUBLIC_COURSE_STATUSES] }, ...visibleToWhere(email) },
      include: {
        instructors: { include: { instructor: true } },
        sessions: true,
        screeningQuestions: true,
        testimonials: {
          // Reviews with words; a rating without words only counts in the average.
          where: { status: 'APPROVED', body: { not: '' }, user: { deletedAt: null } },
          orderBy: { reviewedAt: 'desc' },
          take: 12,
          select: { id: true, body: true, rating: true, user: { select: { profile: { select: { fullNameEn: true, fullNameAr: true } } } } },
        },
      },
    });
    if (!course) throw new NotFoundException('Course not found');
    const [seats, staff, ratings] = await Promise.all([this.seatCounts([course.id]), this.staff.publicGroups(course.id), this.ratings([course.id])]);
    return {
      course: toCourseDetail(course, seats.get(course.id) ?? NO_SEATS, new Date(), staff, ratings.get(course.id) ?? null),
      private: course.visibleToEmails.length > 0,
    };
  }

  /**
   * A free sample lesson (FEATURES.md 2.1): public courses only (a private course has none), and
   * only lessons the course team marked free that are a YouTube video or a reading. Nothing personal.
   */
  async lessonPreview(slug: string, order: number): Promise<LessonPreviewDto> {
    const course = await this.prisma.course.findFirst({
      where: { slug, status: { in: [...PUBLIC_COURSE_STATUSES] }, ...PUBLIC_LISTING },
      select: { slug: true, titleEn: true, titleAr: true, type: true, sessions: { where: { freePreview: true }, orderBy: { order: 'asc' } } },
    });
    const lessons = (course?.sessions ?? []).filter((s) => canPreviewLesson(s));
    const lesson = lessons.find((s) => s.order === order);
    if (!course || !lesson) throw new NotFoundException('Lesson not found');
    const reading = isReadingLesson(lesson);
    return {
      courseSlug: course.slug,
      courseTitleEn: course.titleEn,
      courseTitleAr: course.titleAr,
      free: course.type === 'FREE',
      order: lesson.order,
      titleEn: lesson.titleEn,
      titleAr: lesson.titleAr,
      descriptionEn: lesson.descriptionEn,
      descriptionAr: lesson.descriptionAr,
      videoUrl: reading ? null : lesson.recordingUrl,
      clip: reading ? null : videoClip(lesson),
      readingEn: reading ? lesson.readingEn : null,
      readingAr: reading ? lesson.readingAr : null,
      others: lessons.filter((s) => s.order !== order).map((s) => ({ order: s.order, titleEn: s.titleEn, titleAr: s.titleAr })),
    };
  }

  /** Whether a private course lives at this address (so the page can say "sign in" instead of "not found"). Nothing else. */
  async isPrivate(slug: string): Promise<boolean> {
    const c = await this.prisma.course.findFirst({
      where: { slug, status: { in: [...PUBLIC_COURSE_STATUSES] }, NOT: PUBLIC_LISTING },
      select: { id: true },
    });
    return Boolean(c);
  }

  /** The private courses shared with this account (dashboard "Courses for you"). */
  async privateFor(userId: string): Promise<CourseSummaryDto[]> {
    const email = await viewerEmail(this.prisma, userId);
    if (!email) return [];
    const courses = await this.prisma.course.findMany({
      where: { status: { in: [...PUBLIC_COURSE_STATUSES] }, visibleToEmails: { has: email } },
      include: { instructors: { include: { instructor: true } } },
      orderBy: [{ startDate: 'asc' }, { createdAt: 'desc' }],
    });
    const ids = courses.map((c) => c.id);
    const [seats, ratings] = await Promise.all([this.seatCounts(ids), this.ratings(ids)]);
    const now = new Date();
    return courses.map((c) => toCourseSummary(c, seats.get(c.id) ?? NO_SEATS, now, ratings.get(c.id) ?? null));
  }

  async myStatus(slug: string, userId: string): Promise<MyCourseStatusDto> {
    const [app, user] = await Promise.all([
      this.prisma.application.findFirst({
        where: { userId, course: { slug } },
        select: { id: true, status: true, enrollment: { select: { id: true } } },
      }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerifiedAt: true } }),
    ]);
    // On the waiting list from this account, or (once the address is confirmed) with this email before it needed an account.
    const interested = user
      ? (await this.prisma.courseInterest.count({
          where: { course: { slug }, OR: user.emailVerifiedAt ? [{ userId }, { email: user.email.toLowerCase() }] : [{ userId }] },
        })) > 0
      : false;
    return { applicationId: app?.id ?? null, status: app?.status ?? null, enrolled: Boolean(app?.enrollment), interested };
  }

  async publicSlugs(): Promise<{ slug: string; updatedAt: Date }[]> {
    return this.prisma.course.findMany({
      where: { status: { in: [...PUBLIC_COURSE_STATUSES] }, ...PUBLIC_LISTING },
      select: { slug: true, updatedAt: true },
    });
  }
}
