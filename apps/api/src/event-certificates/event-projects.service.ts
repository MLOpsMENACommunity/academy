import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  eventCompletionEligible,
  eventProjectOpen,
  hasAdminPermission,
  parseEventRubric,
  rubricMaxScore,
  toCsv,
  validateRubricScores,
  type AdminEventProjectsDto,
  type EventProjectDto,
  type EventProjectGradeInput,
  type EventProjectStatus,
  type EventProjectSubmissionDto,
  type EventProjectSubmitInput,
} from '@academy/shared';
import type { EventProjectSubmission, LiveEvent } from '@prisma/client';
import { capRows } from '../admin/export';
import type { Actor } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { EventCertificatesService, toSummary } from './event-certificates.service';

const CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  zip: 'application/zip',
  csv: 'text/csv',
  json: 'application/json',
  md: 'text/markdown',
  txt: 'text/plain',
};

/** A file name safe for Content-Disposition's plain `filename` (the UTF-8 one goes in `filename*`). */
export function asciiFilename(name: string): string {
  return name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\/]/g, '_').trim() || 'project-data';
}

export const submissionDto = (s: EventProjectSubmission): EventProjectSubmissionDto => ({
  repoUrl: s.repoUrl,
  demoUrl: s.demoUrl,
  extraUrl: s.extraUrl,
  notes: s.notes,
  status: s.status,
  rubricScores: (s.rubricScores ?? {}) as Record<string, number>,
  score: s.score,
  feedback: s.feedback,
  submittedAt: s.submittedAt.toISOString(),
  gradedAt: s.gradedAt?.toISOString() ?? null,
});

/**
 * The optional final project of a community event: attendees read the brief, rubric and data file
 * and submit links until it's graded (closed after the deadline unless the team asks for changes);
 * the team grades it against the rubric. Only attendees (and ACADEMIC admins) see any of it.
 */
@Injectable()
export class EventProjectsService {
  private readonly logger = new Logger(EventProjectsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly certificates: EventCertificatesService,
  ) {}

  private async eventBySlug(slug: string): Promise<LiveEvent> {
    const e = await this.prisma.liveEvent.findUnique({ where: { slug } });
    if (!e || !e.inEvents) throw new NotFoundException('Event not found');
    return e;
  }

  /** The user's attendance, or null for an admin previewing; anyone else is refused. */
  async access(user: AuthUser, eventId: string) {
    const attendance = await this.prisma.eventAttendance.findUnique({ where: { eventId_userId: { eventId, userId: user.id } }, include: { project: true } });
    if (attendance) return attendance;
    if (hasAdminPermission(user, ['ACADEMIC'])) return null;
    throw new ForbiddenException({ code: 'NOT_ATTENDEE', message: 'Only attendees of this event can open its project' });
  }

  async forAttendee(user: AuthUser, slug: string): Promise<EventProjectDto> {
    const e = await this.eventBySlug(slug);
    const a = await this.access(user, e.id);
    const rubric = parseEventRubric(e.projectRubric);
    const sub = a?.project ?? null;
    return {
      eventSlug: e.slug,
      enabled: e.projectEnabled,
      briefEn: e.projectEnabled ? e.projectBriefEn : '',
      briefAr: e.projectEnabled ? e.projectBriefAr : '',
      rubric: e.projectEnabled ? rubric : [],
      maxScore: rubricMaxScore(rubric),
      passScore: e.projectPassScore,
      deadline: e.projectDeadline?.toISOString() ?? null,
      data: e.projectEnabled && e.projectDataKey ? { name: e.projectDataName || 'project-data' } : null,
      open: Boolean(a) && e.projectEnabled && eventProjectOpen(sub, e.projectDeadline),
      attendee: Boolean(a),
      submission: sub ? submissionDto(sub) : null,
      certificates: a ? await this.certificates.forAttendance(a.id) : [],
    };
  }

  async submit(user: AuthUser, slug: string, input: EventProjectSubmitInput): Promise<EventProjectSubmissionDto> {
    const e = await this.eventBySlug(slug);
    const a = await this.prisma.eventAttendance.findUnique({ where: { eventId_userId: { eventId: e.id, userId: user.id } }, include: { project: true } });
    // Admins preview but never submit for themselves.
    if (!a) throw new ForbiddenException({ code: 'NOT_ATTENDEE', message: 'Only attendees of this event can submit a project' });
    if (!e.projectEnabled) throw new NotFoundException('This event has no final project');
    if (a.project?.status === 'GRADED') throw new ConflictException({ code: 'PROJECT_GRADED', message: 'Your project is already graded' });
    if (!eventProjectOpen(a.project, e.projectDeadline)) throw new ConflictException({ code: 'PROJECT_CLOSED', message: 'The deadline has passed' });
    const data = { repoUrl: input.repoUrl, demoUrl: input.demoUrl, extraUrl: input.extraUrl, notes: input.notes, status: 'SUBMITTED' as const, submittedAt: new Date() };
    // Only an ungraded row is updated (a grade landing meanwhile wins).
    const saved = a.project
      ? await this.prisma.eventProjectSubmission.updateMany({ where: { id: a.project.id, status: { not: 'GRADED' } }, data }).then(async (r) => {
          if (r.count !== 1) throw new ConflictException({ code: 'PROJECT_GRADED', message: 'Your project is already graded' });
          return this.prisma.eventProjectSubmission.findUniqueOrThrow({ where: { id: a.project!.id } });
        })
      : await this.prisma.eventProjectSubmission.create({ data: { attendanceId: a.id, ...data } });
    await this.audit.log({ actorId: user.id, action: 'event_project.submitted', entityType: 'EventProjectSubmission', entityId: saved.id, metadata: { eventId: e.id, resubmitted: Boolean(a.project) } });
    return submissionDto(saved);
  }

  async dataFile(user: AuthUser, slug: string): Promise<{ filename: string; contentType: string; body: Buffer }> {
    const e = await this.eventBySlug(slug);
    await this.access(user, e.id);
    if (!e.projectEnabled || !e.projectDataKey) throw new NotFoundException('No data file');
    const body = await this.storage.get(e.projectDataKey);
    if (!body) throw new NotFoundException('No data file');
    const filename = e.projectDataName || `${e.slug}-data.${e.projectDataKey.split('.').pop() ?? 'bin'}`;
    const ext = (filename.split('.').pop() ?? '').toLowerCase();
    return { filename, contentType: CONTENT_TYPES[ext] ?? 'application/octet-stream', body };
  }

  // ------------------------------------------------------------------ admin

  private async event(id: string): Promise<LiveEvent> {
    const e = await this.prisma.liveEvent.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Event not found');
    return e;
  }

  private submissions(eventId: string, status?: EventProjectStatus) {
    return this.prisma.eventProjectSubmission.findMany({
      where: { attendance: { eventId, user: { deletedAt: null } }, ...(status ? { status } : {}) },
      orderBy: { submittedAt: 'asc' },
      take: 5001,
      include: { attendance: { select: { id: true, fullName: true, user: { select: { email: true } }, certificates: { where: { kind: 'COMPLETION' } } } } },
    });
  }

  async list(eventId: string, status?: EventProjectStatus): Promise<AdminEventProjectsDto> {
    const e = await this.event(eventId);
    const rubric = parseEventRubric(e.projectRubric);
    const [all, attendees] = await Promise.all([this.submissions(eventId), this.prisma.eventAttendance.count({ where: { eventId, user: { deletedAt: null } } })]);
    const rows = all.slice(0, 5000).map((s) => ({
      ...submissionDto(s),
      id: s.id,
      attendanceId: s.attendance.id,
      name: s.attendance.fullName,
      email: s.attendance.user.email,
      completionEligible: eventCompletionEligible(s, e.projectPassScore),
      completion: s.attendance.certificates[0] ? toSummary(s.attendance.certificates[0]) : null,
    }));
    return {
      event: {
        id: e.id,
        slug: e.slug,
        titleEn: e.titleEn,
        titleAr: e.titleAr,
        projectEnabled: e.projectEnabled,
        rubric,
        maxScore: rubricMaxScore(rubric),
        passScore: e.projectPassScore,
        deadline: e.projectDeadline?.toISOString() ?? null,
      },
      rows: status ? rows.filter((r) => r.status === status) : rows,
      counts: {
        submitted: rows.filter((r) => r.status === 'SUBMITTED').length,
        changesRequested: rows.filter((r) => r.status === 'CHANGES_REQUESTED').length,
        graded: rows.filter((r) => r.status === 'GRADED').length,
        passing: rows.filter((r) => r.completionEligible).length,
        attendees,
      },
    };
  }

  async csv(eventId: string, status: EventProjectStatus | undefined, admin: Actor): Promise<string> {
    const e = await this.event(eventId);
    const rubric = parseEventRubric(e.projectRubric);
    const list = await this.submissions(eventId, status);
    await this.audit.log({ actorId: admin.id, action: 'event_projects.exported', entityType: 'LiveEvent', entityId: eventId, metadata: { count: list.length, status: status ?? null } });
    return toCsv(
      ['Name', 'Email', 'Status', 'Repository', 'Demo', 'Extra link', 'Notes', ...rubric.map((c) => `${c.en} (/${c.points})`), 'Score', 'Passing', 'Feedback', 'Submitted at', 'Graded at'],
      capRows(list, (s) => {
        const scores = (s.rubricScores ?? {}) as Record<string, number>;
        return [
          s.attendance.fullName,
          s.attendance.user.email,
          s.status,
          s.repoUrl,
          s.demoUrl ?? '',
          s.extraUrl ?? '',
          s.notes,
          ...rubric.map((c) => scores[c.key] ?? ''),
          s.score ?? '',
          eventCompletionEligible(s, e.projectPassScore) ? 'yes' : 'no',
          s.feedback,
          s.submittedAt.toISOString(),
          s.gradedAt?.toISOString() ?? '',
        ];
      }),
    );
  }

  /** Grade (points per rubric criterion, feedback) or ask for changes (reopens the submission). Emails the student. */
  async grade(submissionId: string, input: EventProjectGradeInput, admin: Actor): Promise<EventProjectSubmissionDto> {
    const s = await this.prisma.eventProjectSubmission.findUnique({
      where: { id: submissionId },
      include: { attendance: { select: { userId: true, eventId: true, event: true, user: { select: { email: true, locale: true, deletedAt: true } } } } },
    });
    if (!s) throw new NotFoundException('Submission not found');
    const e = s.attendance.event;
    const rubric = parseEventRubric(e.projectRubric);
    const graded = input.status === 'GRADED';
    const check = validateRubricScores(rubric, input.rubricScores, graded);
    if (!check.ok) {
      throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: check.errors.map((x) => ({ path: `rubricScores.${x.key}`, message: x.message })) });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.eventProjectSubmission.update({
        where: { id: submissionId },
        data: { status: input.status, rubricScores: check.scores, score: graded ? check.total : null, feedback: input.feedback, gradedAt: new Date(), gradedById: admin.id },
      });
      await this.audit.log(
        { actorId: admin.id, action: graded ? 'event_project.graded' : 'event_project.changes_requested', entityType: 'EventProjectSubmission', entityId: submissionId, metadata: { eventId: e.id, userId: s.attendance.userId, score: u.score } },
        tx,
      );
      return u;
    });
    if (!s.attendance.user.deletedAt) {
      const maxScore = rubricMaxScore(rubric);
      const passed = graded && e.projectPassScore !== null ? eventCompletionEligible(updated, e.projectPassScore) : null;
      await this.notifications
        .create(s.attendance.userId, {
          type: 'event.project_graded',
          titleEn: graded ? `Your ${e.titleEn} project is graded` : `Changes requested on your ${e.titleEn} project`,
          titleAr: graded ? `تم تقييم مشروعك في ${e.titleAr || e.titleEn}` : `مطلوب تعديلات على مشروعك في ${e.titleAr || e.titleEn}`,
          bodyEn: graded ? `Score: ${updated.score}/${maxScore}. Read the feedback on the event page.` : 'Read the feedback on the event page and send your project again.',
          bodyAr: graded ? `الدرجة: ${updated.score} من ${maxScore}. اقرأ الملاحظات في صفحة الفعالية.` : 'اقرأ الملاحظات في صفحة الفعالية وأرسل مشروعك مرة أخرى.',
          link: `/events/${e.slug}`,
        })
        .catch((err: unknown) => this.logger.error(`Project notification failed: ${(err as Error).name}`));
      const locale = s.attendance.user.locale;
      void this.email.send(s.attendance.user.email, locale, {
        name: 'eventProjectGraded',
        eventTitle: (locale === 'ar' && e.titleAr) || e.titleEn,
        status: input.status,
        score: updated.score,
        maxScore,
        passed,
        url: this.email.url(locale, `/events/${e.slug}`),
      });
    }
    return submissionDto(updated);
  }
}
