import { ConflictException, GoneException, Inject, Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import {
  certificatePath,
  eventCertificateLine,
  eventCompletionEligible,
  formatSerial,
  linkedInAddUrl,
  normalizeSerial,
  parseEventRubric,
  rubricMaxScore,
  SERIAL_RANDOM_LENGTH,
  toCsv,
  type EventCertificateRosterDto,
  type EventCertificateSummary,
  type EventIssueOutcome,
  type EventIssueResultDto,
  type IssueEventCertificatesInput,
  type MyCertificateDto,
  type PublicCertificateDto,
} from '@academy/shared';
import { Prisma, type CertificateKind, type EventCertificate, type LiveEvent } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { capRows } from '../admin/export';
import type { Actor } from '../applications/workflow.service';
import { AuditService } from '../audit/audit.service';
import { CertificatesService, type CertificateSource } from '../certificates/certificates.service';
import { dateEn } from '../certificates/dates';
import { freeSerial } from '../certificates/serial-space';
import { ENV } from '../config/config.module';
import type { Env } from '../config/env';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

/** Same folder as course certificate PDFs. */
const PDF_CACHE = 'certificate-pdfs';

const certInclude = {
  attendance: {
    select: {
      userId: true,
      eventId: true,
      user: { select: { deletedAt: true, anonymizedAt: true } },
      event: { select: { slug: true, kind: true, mode: true, partnerName: true, startsAt: true, venueEn: true, city: true } },
    },
  },
} as const;
type CertWithEvent = Prisma.EventCertificateGetPayload<{ include: typeof certInclude }>;

/** Thrown for an attendee who can't get the certificate; `code` is the outcome. */
export class EventIssueRefused extends ConflictException {
  constructor(public readonly outcome: 'NO_NAME' | 'NOT_ELIGIBLE' | 'NOT_ATTENDEE', message: string) {
    super({ code: outcome, message });
  }
}

/** The English labels of the tracks an attendee picked, from the event's [{ key, en, ar }]. */
export function trackNamesOf(tracks: unknown, picked: string[]): string[] {
  const list = Array.isArray(tracks) ? (tracks as { key?: unknown; en?: unknown }[]) : [];
  return picked.flatMap((k) => {
    const t = list.find((x) => x && x.key === k);
    return t && typeof t.en === 'string' && t.en.trim() ? [t.en.trim()] : [];
  });
}

export const toSummary = (c: EventCertificate): EventCertificateSummary => ({
  id: c.id,
  kind: c.kind,
  serial: c.serial,
  issuedAt: c.issuedAt.toISOString(),
  revokedAt: c.revokedAt?.toISOString() ?? null,
  revokeReason: c.revokeReason,
});

/**
 * Community event certificates: Certificate of Attendance (sent by the team, all at once or one by
 * one) and Certificate of Completion (a passing graded final project). One per attendance and kind.
 * Same serial space, public page, PDF designs, LinkedIn link and email style as course certificates;
 * registered with CertificatesService as a CertificateSource so the shared routes find them.
 */
@Injectable()
export class EventCertificatesService implements OnModuleInit, CertificateSource {
  private readonly logger = new Logger(EventCertificatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
    private readonly certificates: CertificatesService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    this.certificates.addSource(this);
  }

  private verifyUrl(serial: string): string {
    return `${this.env.WEB_URL}${certificatePath('en', serial)}`;
  }

  private async event(id: string): Promise<LiveEvent> {
    const e = await this.prisma.liveEvent.findUnique({ where: { id } });
    if (!e) throw new NotFoundException('Event not found');
    return e;
  }

  // ------------------------------------------------------------------ admin roster and CSV

  private attendees(eventId: string) {
    return this.prisma.eventAttendance.findMany({
      where: { eventId, user: { deletedAt: null } },
      orderBy: { checkedInAt: 'asc' },
      take: 5001,
      include: { user: { select: { email: true } }, certificates: true, project: { select: { status: true, score: true } } },
    });
  }

  async roster(eventId: string): Promise<EventCertificateRosterDto> {
    const e = await this.event(eventId);
    const list = (await this.attendees(eventId)).slice(0, 5000);
    const rows = list.map((a) => {
      const att = a.certificates.find((c) => c.kind === 'ATTENDANCE');
      const comp = a.certificates.find((c) => c.kind === 'COMPLETION');
      return {
        attendanceId: a.id,
        userId: a.userId,
        name: a.fullName,
        email: a.user.email,
        headline: a.headline,
        checkedInAt: a.checkedInAt.toISOString(),
        project: a.project ? { status: a.project.status, score: a.project.score } : null,
        completionEligible: e.projectEnabled && eventCompletionEligible(a.project, e.projectPassScore),
        attendance: att ? toSummary(att) : null,
        completion: comp ? toSummary(comp) : null,
      };
    });
    return {
      event: { id: e.id, slug: e.slug, titleEn: e.titleEn, titleAr: e.titleAr, projectEnabled: e.projectEnabled, projectPassScore: e.projectPassScore, maxScore: rubricMaxScore(parseEventRubric(e.projectRubric)) },
      rows,
      counts: {
        attendees: rows.length,
        attendanceIssued: rows.filter((r) => r.attendance && !r.attendance.revokedAt).length,
        completionEligible: rows.filter((r) => r.completionEligible).length,
        completionIssued: rows.filter((r) => r.completion && !r.completion.revokedAt).length,
        revoked: rows.filter((r) => r.attendance?.revokedAt || r.completion?.revokedAt).length,
      },
    };
  }

  async rosterCsv(eventId: string, admin: Actor): Promise<string> {
    const e = await this.event(eventId);
    const list = await this.attendees(eventId);
    await this.audit.log({ actorId: admin.id, action: 'event_certificates.exported', entityType: 'LiveEvent', entityId: eventId, metadata: { count: list.length } });
    const cell = (c: EventCertificate | undefined) => (c ? [c.revokedAt ? 'revoked' : 'issued', c.serial, c.issuedAt.toISOString()] : ['', '', '']);
    return toCsv(
      ['Name', 'Email', 'Headline', 'Checked in at', 'Project status', 'Project score', 'Completion eligible', 'Attendance', 'Attendance serial', 'Attendance issued at', 'Completion', 'Completion serial', 'Completion issued at'],
      capRows(list, (a) => [
        a.fullName,
        a.user.email,
        a.headline,
        a.checkedInAt.toISOString(),
        a.project?.status ?? '',
        a.project?.score ?? '',
        e.projectEnabled && eventCompletionEligible(a.project, e.projectPassScore) ? 'yes' : 'no',
        ...cell(a.certificates.find((c) => c.kind === 'ATTENDANCE')),
        ...cell(a.certificates.find((c) => c.kind === 'COMPLETION')),
      ]),
    );
  }

  // ------------------------------------------------------------------ issue, revoke, re-issue

  /** What's printed, as it is today: the name typed at check-in, the event title, the tracks picked. */
  private async snapshot(attendanceId: string) {
    const a = await this.prisma.eventAttendance.findUnique({
      where: { id: attendanceId },
      include: { event: true, user: { select: { email: true, locale: true, deletedAt: true } }, project: { select: { status: true, score: true } } },
    });
    if (!a) throw new EventIssueRefused('NOT_ATTENDEE', 'Not an attendee of this event');
    return {
      attendance: a,
      data: { nameOnCertificate: a.fullName.trim(), eventTitleEn: a.event.titleEn, eventTitleAr: a.event.titleAr, trackNames: trackNamesOf(a.event.tracks, a.tracks) },
    };
  }

  /**
   * Issues one attendance's certificate of a kind (the single entry point; bulk calls it per
   * attendee). Idempotent: an existing one (valid or revoked) comes back with created=false.
   * Completion needs a graded project that passes; nobody's certificate is ever issued silently
   * to the wrong person: refusals throw EventIssueRefused.
   */
  async issue(attendanceId: string, kind: CertificateKind, opts: { issuedById: string | null }): Promise<{ certificate: EventCertificate; created: boolean }> {
    const existing = await this.prisma.eventCertificate.findUnique({ where: { attendanceId_kind: { attendanceId, kind } } });
    if (existing) return { certificate: existing, created: false };
    const { attendance, data } = await this.snapshot(attendanceId);
    if (attendance.user.deletedAt) throw new EventIssueRefused('NOT_ATTENDEE', 'This attendee deleted their account');
    if (kind === 'COMPLETION' && !(attendance.event.projectEnabled && eventCompletionEligible(attendance.project, attendance.event.projectPassScore))) {
      throw new EventIssueRefused('NOT_ELIGIBLE', 'The final project is not graded as passing');
    }
    if (!data.nameOnCertificate) throw new EventIssueRefused('NO_NAME', 'The attendee has no name to print');
    for (let attempt = 0; ; attempt++) {
      try {
        const serial = await freeSerial(this.prisma, () => formatSerial(new Date().getUTCFullYear(), randomBytes(SERIAL_RANDOM_LENGTH)));
        const certificate = await this.prisma.$transaction(async (tx) => {
          const c = await tx.eventCertificate.create({ data: { attendanceId, kind, serial, issuedById: opts.issuedById, ...data } });
          await this.audit.log(
            { actorId: opts.issuedById, action: 'event_certificate.issued', entityType: 'EventCertificate', entityId: c.id, metadata: { eventId: attendance.eventId, userId: attendance.userId, kind, serial } },
            tx,
          );
          return c;
        });
        await this.announce(certificate, attendance);
        return { certificate, created: true };
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          const target = String((err.meta as { target?: unknown } | undefined)?.target ?? '');
          // Two admins at once: the other request won.
          if (target.includes('attendanceId')) return { certificate: await this.prisma.eventCertificate.findUniqueOrThrow({ where: { attendanceId_kind: { attendanceId, kind } } }), created: false };
          if (attempt < 3) continue;
        }
        throw err;
      }
    }
  }

  /** For an automatic issue at check-in (LiveEvent.attendanceCertificate): safe to call any time; a missing name is skipped. */
  async issueAttendance(attendanceId: string): Promise<EventCertificate | null> {
    try {
      return (await this.issue(attendanceId, 'ATTENDANCE', { issuedById: null })).certificate;
    } catch (err) {
      if (err instanceof EventIssueRefused) return null;
      throw err;
    }
  }

  /** Admin "Send now": every attendee without this certificate (`all`), or the selected ones. */
  async issueBulk(eventId: string, input: IssueEventCertificatesInput, admin: Actor): Promise<EventIssueResultDto> {
    const e = await this.event(eventId);
    const list = await this.prisma.eventAttendance.findMany({
      where: { eventId, user: { deletedAt: null }, ...(input.all ? {} : { id: { in: [...new Set(input.attendanceIds)] } }) },
      orderBy: { checkedInAt: 'asc' },
      select: { id: true, certificates: { where: { kind: input.kind }, select: { serial: true, revokedAt: true } }, project: { select: { status: true, score: true } } },
    });
    const byId = new Map(list.map((a) => [a.id, a]));
    // "All": only those without one, and for completion only those whose project passes.
    const ids = input.all
      ? list.filter((a) => !a.certificates.length && (input.kind === 'ATTENDANCE' || (e.projectEnabled && eventCompletionEligible(a.project, e.projectPassScore)))).map((a) => a.id)
      : [...new Set(input.attendanceIds)];
    const results: EventIssueResultDto['results'] = [];
    for (const attendanceId of ids) {
      const a = byId.get(attendanceId);
      let outcome: EventIssueOutcome;
      let serial: string | undefined;
      if (!a) outcome = 'NOT_ATTENDEE';
      else if (a.certificates[0]) {
        outcome = a.certificates[0].revokedAt ? 'REVOKED' : 'ALREADY_ISSUED';
        serial = a.certificates[0].serial;
      } else {
        try {
          const r = await this.issue(attendanceId, input.kind, { issuedById: admin.id });
          outcome = r.created ? 'ISSUED' : r.certificate.revokedAt ? 'REVOKED' : 'ALREADY_ISSUED';
          serial = r.certificate.serial;
        } catch (err) {
          if (!(err instanceof EventIssueRefused)) throw err;
          outcome = err.outcome;
        }
      }
      results.push({ attendanceId, outcome, ...(serial ? { serial } : {}) });
    }
    return { results, issued: results.filter((r) => r.outcome === 'ISSUED').length };
  }

  private async lockPdfKey(tx: Prisma.TransactionClient, id: string): Promise<string | null> {
    const rows = await tx.$queryRaw<{ pdfKey: string | null }[]>`SELECT "pdfKey" FROM "EventCertificate" WHERE "id" = ${id} FOR UPDATE`;
    return rows[0]?.pdfKey ?? null;
  }

  async revoke(id: string, reason: string, admin: Actor): Promise<void> {
    const c = await this.prisma.eventCertificate.findUnique({ where: { id }, include: certInclude });
    if (!c) throw new NotFoundException('Certificate not found');
    const pdfKey = await this.prisma.$transaction(async (tx) => {
      const key = await this.lockPdfKey(tx, id);
      const r = await tx.eventCertificate.updateMany({ where: { id, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: reason, pdfKey: null } });
      if (r.count !== 1) throw new ConflictException({ code: 'ALREADY_REVOKED', message: 'This certificate is already revoked' });
      await this.audit.log(
        { actorId: admin.id, action: 'event_certificate.revoked', entityType: 'EventCertificate', entityId: id, metadata: { eventId: c.attendance.eventId, userId: c.attendance.userId, kind: c.kind, serial: c.serial } },
        tx,
      );
      return key;
    });
    if (pdfKey) await this.safeDelete(pdfKey);
  }

  /** Same serial, valid again if revoked, with a fresh snapshot (name, title, tracks), a new date and a new PDF. */
  async reissue(id: string, admin: Actor): Promise<void> {
    const c = await this.prisma.eventCertificate.findUnique({ where: { id }, include: certInclude });
    if (!c) throw new NotFoundException('Certificate not found');
    if (c.attendance.user.deletedAt) throw new ConflictException({ code: 'ACCOUNT_DELETED', message: 'This attendee deleted their account' });
    const { attendance, data } = await this.snapshot(c.attendanceId);
    if (!data.nameOnCertificate) throw new ConflictException({ code: 'NO_NAME', message: 'The attendee has no name to print' });
    const { updated, pdfKey } = await this.prisma.$transaction(async (tx) => {
      const key = await this.lockPdfKey(tx, id);
      const u = await tx.eventCertificate.update({ where: { id }, data: { ...data, issuedAt: new Date(), issuedById: admin.id, revokedAt: null, revokeReason: null, pdfKey: null } });
      await this.audit.log(
        {
          actorId: admin.id,
          action: 'event_certificate.reissued',
          entityType: 'EventCertificate',
          entityId: id,
          metadata: { eventId: c.attendance.eventId, userId: c.attendance.userId, kind: c.kind, serial: c.serial, wasRevoked: Boolean(c.revokedAt) },
        },
        tx,
      );
      return { updated: u, pdfKey: key };
    });
    if (pdfKey) await this.safeDelete(pdfKey);
    await this.announce(updated, attendance);
  }

  /** English email (bulk lane, like course certificates) and an in-app notification. */
  private async announce(c: EventCertificate, a: { userId: string; user: { email: string; deletedAt: Date | null }; event: { titleEn: string; titleAr: string } }): Promise<void> {
    if (a.user.deletedAt) return;
    const attendance = c.kind === 'ATTENDANCE';
    await this.notifications
      .create(a.userId, {
        type: 'certificate.issued',
        titleEn: `Your certificate for ${a.event.titleEn}`,
        titleAr: `شهادتك في ${a.event.titleAr || a.event.titleEn}`,
        bodyEn: attendance ? 'Thank you for joining! Download your Certificate of Attendance or add it to LinkedIn.' : 'Congratulations! Download your Certificate of Completion or add it to LinkedIn.',
        bodyAr: attendance ? 'شكرًا لحضورك! نزّل شهادة الحضور أو أضفها إلى LinkedIn.' : 'مبروك! نزّل شهادة الإتمام أو أضفها إلى LinkedIn.',
        link: `/certificates/${c.serial}`,
      })
      .catch((err: unknown) => this.logger.error(`Event certificate notification failed: ${(err as Error).name}`));
    const verifyUrl = this.verifyUrl(c.serial);
    void this.email.send(
      a.user.email,
      'en',
      {
        name: 'eventCertificateIssued',
        attendance,
        holderName: c.nameOnCertificate,
        eventTitle: c.eventTitleEn,
        serial: c.serial,
        issuedOn: dateEn(c.issuedAt),
        verifyUrl,
        downloadUrl: `${this.env.WEB_URL}/api/certificates/${c.serial}/pdf`,
        linkedInUrl: linkedInAddUrl({ courseTitle: c.eventTitleEn, issuedAt: c.issuedAt, verifyUrl, serial: c.serial }),
      },
      { bulk: true },
    );
  }

  // ------------------------------------------------------------------ students (CertificateSource)

  private toMine(c: EventCertificate & { attendance: { event: { slug: string } } }): MyCertificateDto {
    return {
      id: c.id,
      serial: c.serial,
      status: c.revokedAt ? 'REVOKED' : 'VALID',
      issuedAt: c.issuedAt.toISOString(),
      grade: c.grade,
      courseSlug: null,
      courseTitleEn: c.eventTitleEn,
      courseTitleAr: c.eventTitleAr || c.eventTitleEn,
      nameOnCertificate: c.nameOnCertificate,
      pdf: !c.revokedAt,
      eventSlug: c.attendance.event.slug,
      kind: c.kind,
    };
  }

  async mine(userId: string): Promise<MyCertificateDto[]> {
    const list = await this.prisma.eventCertificate.findMany({
      where: { attendance: { userId } },
      orderBy: { issuedAt: 'desc' },
      include: { attendance: { select: { event: { select: { slug: true } } } } },
    });
    return list.map((c) => this.toMine(c));
  }

  /** The attendee's certificates for one event (the event page's panel). */
  async forAttendance(attendanceId: string): Promise<MyCertificateDto[]> {
    const list = await this.prisma.eventCertificate.findMany({
      where: { attendanceId },
      orderBy: { issuedAt: 'asc' },
      include: { attendance: { select: { event: { select: { slug: true } } } } },
    });
    return list.map((c) => this.toMine(c));
  }

  private async bySerial(raw: string): Promise<CertWithEvent | null> {
    const serial = normalizeSerial(raw);
    return serial ? this.prisma.eventCertificate.findUnique({ where: { serial }, include: certInclude }) : null;
  }

  async publicView(raw: string): Promise<PublicCertificateDto | null> {
    const c = await this.bySerial(raw);
    if (!c) return null;
    if (c.attendance.user.deletedAt || c.attendance.user.anonymizedAt) return { status: 'UNAVAILABLE', serial: c.serial };
    return {
      status: c.revokedAt ? 'REVOKED' : 'VALID',
      kind: c.kind,
      serial: c.serial,
      name: c.nameOnCertificate,
      nameAr: null,
      courseSlug: null,
      courseTitleEn: c.eventTitleEn,
      courseTitleAr: c.eventTitleAr || c.eventTitleEn,
      instructors: [],
      issuedAt: c.issuedAt.toISOString(),
      grade: c.grade,
      revokedAt: c.revokedAt?.toISOString() ?? null,
      pdf: !c.revokedAt,
      eventSlug: c.attendance.event.slug,
    };
  }

  private assertDownloadable(c: CertWithEvent): void {
    if (c.attendance.user.deletedAt || c.attendance.user.anonymizedAt) throw new NotFoundException('Certificate not found');
    if (c.revokedAt) throw new GoneException({ code: 'REVOKED', message: 'This certificate has been revoked' });
  }

  async publicPdf(raw: string): Promise<{ filename: string; body: Buffer } | null> {
    const c = await this.bySerial(raw);
    if (!c) return null;
    this.assertDownloadable(c);
    return { filename: `${c.serial}.pdf`, body: await this.pdf(c) };
  }

  async myPdf(userId: string, raw: string): Promise<{ filename: string; body: Buffer } | null> {
    const c = await this.bySerial(raw);
    if (!c) return null;
    // Someone else's certificate looks exactly like an unknown one.
    if (c.attendance.userId !== userId) throw new NotFoundException('Certificate not found');
    this.assertDownloadable(c);
    return { filename: `${c.serial}.pdf`, body: await this.pdf(c) };
  }

  /** The PDF's fields: the course templates with the event as the subject and the founder's signature alone. */
  static pdfData(c: Pick<EventCertificate, 'kind' | 'serial' | 'nameOnCertificate' | 'eventTitleEn' | 'trackNames' | 'issuedAt'>, event: Parameters<typeof eventCertificateLine>[1], verifyUrl: string) {
    return {
      kind: c.kind,
      serial: c.serial,
      name: c.nameOnCertificate,
      courseTitle: c.eventTitleEn,
      courseDescription: eventCertificateLine(c.kind, event, c.trackNames),
      instructors: [],
      issuedAt: c.issuedAt,
      verifyUrl,
    };
  }

  private async pdf(c: CertWithEvent): Promise<Buffer> {
    if (c.pdfKey?.startsWith(`${PDF_CACHE}/`)) {
      try {
        const cached = await this.storage.get(c.pdfKey);
        if (cached) return cached;
      } catch (err) {
        this.logger.warn(`Cached event certificate PDF unreadable, rendering again: ${(err as Error).name}`);
      }
    }
    const { renderCertificatePdf } = await import('../certificates/pdf');
    const body = await renderCertificatePdf(EventCertificatesService.pdfData(c, c.attendance.event, this.verifyUrl(c.serial)));
    try {
      const key = await this.storage.put(PDF_CACHE, body, 'application/pdf');
      const r = await this.prisma.eventCertificate.updateMany({ where: { id: c.id, pdfKey: c.pdfKey, revokedAt: null, updatedAt: c.updatedAt }, data: { pdfKey: key } });
      if (r.count !== 1) await this.safeDelete(key);
      else if (c.pdfKey) await this.safeDelete(c.pdfKey);
    } catch (err) {
      this.logger.warn(`Could not cache an event certificate PDF: ${(err as Error).name}`);
    }
    return body;
  }

  private async safeDelete(key: string): Promise<void> {
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn(`Could not delete an event certificate PDF: ${(err as Error).name}`);
    }
  }
}
