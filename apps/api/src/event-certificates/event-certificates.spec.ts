import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { SERIAL_PATTERN } from '@academy/shared';
import type { AuthUser } from '../common/decorators';
import { renderCertificatePdf } from '../certificates/pdf';
import { freeSerial, serialInUse } from '../certificates/serial-space';
import { EventCertificatesService, EventIssueRefused, trackNamesOf } from './event-certificates.service';
import { asciiFilename, EventProjectsService } from './event-projects.service';

/* eslint-disable @typescript-eslint/no-explicit-any */

const event = {
  id: 'ev1',
  slug: 'gdg-assiut',
  inEvents: true,
  titleEn: 'GDG Assiut: MLOps hands-on',
  titleAr: 'GDG أسيوط',
  kind: 'WORKSHOP',
  mode: 'OFFLINE',
  partnerName: 'GDG Assiut',
  startsAt: new Date('2026-12-10T08:00:00Z'),
  venueEn: 'Badr University in Assiut',
  city: 'Assiut',
  tracks: [],
  projectEnabled: true,
  projectBriefEn: 'Build a RAG assistant',
  projectBriefAr: 'ابنِ مساعدًا',
  projectRubric: [{ key: 'rag', en: 'RAG', ar: 'RAG', points: 100 }],
  projectPassScore: 70,
  projectDeadline: new Date('2026-12-20T22:00:00Z'),
  projectDataKey: 'media/abc.pdf',
  projectDataName: 'mlops-mena.pdf',
};

const student: AuthUser = { id: 'u1', role: 'STUDENT', adminPermissions: [], amr: 'pwd', authTime: new Date() };
const academic: AuthUser = { id: 'a1', role: 'ADMIN', adminPermissions: ['ACADEMIC'], amr: 'pwd', authTime: new Date() };

function attendanceRow(over: Record<string, unknown> = {}) {
  return { id: 'att1', eventId: 'ev1', userId: 'u1', fullName: 'Test Person', tracks: [], event, user: { email: 'x@y.z', locale: 'en', deletedAt: null }, project: null, ...over };
}

function certService(prisma: any) {
  const audit = { log: jest.fn() };
  const email = { send: jest.fn(), url: (l: string, p: string) => `https://academy.test/${l}${p}` };
  const notifications = { create: jest.fn().mockResolvedValue({}) };
  const certificates = { addSource: jest.fn() };
  const svc = new EventCertificatesService(prisma, audit as any, email as any, notifications as any, {} as any, certificates as any, { WEB_URL: 'https://academy.test' } as any);
  return { svc, audit, email, notifications };
}

describe('serial space', () => {
  const prisma = (taken: string[]) => ({
    certificate: { count: jest.fn(({ where }) => Promise.resolve(taken.includes(where.serial) ? 1 : 0)) },
    eventCertificate: { count: jest.fn(({ where }) => Promise.resolve(taken.includes(where.serial) ? 1 : 0)) },
    externalCertificate: { count: jest.fn(({ where }) => Promise.resolve(taken.includes(where.code) ? 1 : 0)) },
  });

  it('a serial used by a course, event or imported certificate is taken', async () => {
    expect(await serialInUse(prisma(['MMA-2026-AAAAAAAA']) as any, 'MMA-2026-AAAAAAAA')).toBe(true);
    expect(await serialInUse(prisma([]) as any, 'MMA-2026-AAAAAAAA')).toBe(false);
  });

  it('draws again until the serial is free in every table', async () => {
    const draws = ['MMA-2026-AAAAAAAA', 'MMA-2026-BBBBBBBB', 'MMA-2026-CCCCCCCC'];
    let i = 0;
    const s = await freeSerial(prisma(['MMA-2026-AAAAAAAA', 'MMA-2026-BBBBBBBB']) as any, () => draws[i++]!);
    expect(s).toBe('MMA-2026-CCCCCCCC');
    await expect(freeSerial(prisma(draws) as any, () => draws[0]!, 3)).rejects.toThrow();
  });
});

describe('EventCertificatesService.issue (eligibility)', () => {
  function prismaFor(attendance: any) {
    const created: any[] = [];
    const prisma: any = {
      eventCertificate: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(({ data }) => {
          const c = { id: 'c1', issuedAt: new Date('2026-12-11T10:00:00Z'), revokedAt: null, revokeReason: null, grade: null, pdfKey: null, ...data };
          created.push(c);
          return Promise.resolve(c);
        }),
      },
      certificate: { count: jest.fn().mockResolvedValue(0) },
      externalCertificate: { count: jest.fn().mockResolvedValue(0) },
      eventAttendance: { findUnique: jest.fn().mockResolvedValue(attendance) },
    };
    prisma.$transaction = (fn: (tx: any) => unknown) => fn(prisma);
    return { prisma, created };
  }

  it('issues the Certificate of Attendance to an attendee, with a random MMA serial, the check-in name and an English email', async () => {
    const { prisma, created } = prismaFor(attendanceRow());
    const { svc, email, audit } = certService(prisma);
    const r = await svc.issue('att1', 'ATTENDANCE', { issuedById: 'a1' });
    expect(r.created).toBe(true);
    expect(created[0]).toMatchObject({ kind: 'ATTENDANCE', nameOnCertificate: 'Test Person', eventTitleEn: event.titleEn });
    expect(created[0].serial).toMatch(SERIAL_PATTERN);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'event_certificate.issued' }), prisma);
    expect(email.send).toHaveBeenCalledWith('x@y.z', 'en', expect.objectContaining({ name: 'eventCertificateIssued', attendance: true }), { bulk: true });
  });

  it('is idempotent: an existing certificate comes back unchanged', async () => {
    const { prisma } = prismaFor(attendanceRow());
    prisma.eventCertificate.findUnique.mockResolvedValue({ id: 'old', serial: 'MMA-2026-AAAAAAAA' });
    const { svc } = certService(prisma);
    expect(await svc.issue('att1', 'ATTENDANCE', { issuedById: null })).toEqual({ certificate: { id: 'old', serial: 'MMA-2026-AAAAAAAA' }, created: false });
    expect(prisma.eventCertificate.create).not.toHaveBeenCalled();
  });

  it('refuses completion without a graded project at the pass score', async () => {
    for (const project of [null, { status: 'SUBMITTED', score: 90 }, { status: 'GRADED', score: 69 }]) {
      const { prisma } = prismaFor(attendanceRow({ project }));
      await expect(certService(prisma).svc.issue('att1', 'COMPLETION', { issuedById: 'a1' })).rejects.toMatchObject({ outcome: 'NOT_ELIGIBLE' });
    }
    const { prisma, created } = prismaFor(attendanceRow({ project: { status: 'GRADED', score: 70 } }));
    await certService(prisma).svc.issue('att1', 'COMPLETION', { issuedById: 'a1' });
    expect(created[0].kind).toBe('COMPLETION');
  });

  it('refuses a missing name, a deleted account and a non-attendee', async () => {
    await expect(certService(prismaFor(attendanceRow({ fullName: '  ' })).prisma).svc.issue('att1', 'ATTENDANCE', { issuedById: null })).rejects.toMatchObject({ outcome: 'NO_NAME' });
    await expect(certService(prismaFor(attendanceRow({ user: { email: 'x', locale: 'en', deletedAt: new Date() } })).prisma).svc.issue('att1', 'ATTENDANCE', { issuedById: null })).rejects.toBeInstanceOf(
      EventIssueRefused,
    );
    await expect(certService(prismaFor(null).prisma).svc.issue('nope', 'ATTENDANCE', { issuedById: null })).rejects.toMatchObject({ outcome: 'NOT_ATTENDEE' });
    expect(await certService(prismaFor(attendanceRow({ fullName: '' })).prisma).svc.issueAttendance('att1')).toBeNull();
  });

  it('prints the English labels of the picked tracks', () => {
    expect(trackNamesOf([{ key: 'ml', en: 'MLOps', ar: 'م' }, { key: 'llm', en: 'LLMOps', ar: 'ل' }], ['llm', 'zzz'])).toEqual(['LLMOps']);
    expect(trackNamesOf(null, ['x'])).toEqual([]);
  });
});

describe('EventProjectsService access', () => {
  function projectsService(attendance: any) {
    const prisma: any = {
      liveEvent: { findUnique: jest.fn().mockResolvedValue(event) },
      eventAttendance: { findUnique: jest.fn().mockResolvedValue(attendance) },
      eventProjectSubmission: { create: jest.fn(({ data }) => Promise.resolve({ id: 's1', rubricScores: {}, score: null, feedback: '', gradedAt: null, ...data })), updateMany: jest.fn() },
    };
    const storage = { get: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4')) };
    const certs = { forAttendance: jest.fn().mockResolvedValue([]) };
    const svc = new EventProjectsService(prisma, { log: jest.fn() } as any, {} as any, {} as any, storage as any, certs as any);
    return { svc, prisma, storage };
  }

  it('a non-attendee can neither open the project, download the data nor submit', async () => {
    const { svc, storage } = projectsService(null);
    await expect(svc.forAttendee(student, 'gdg-assiut')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.dataFile(student, 'gdg-assiut')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.submit(student, 'gdg-assiut', { repoUrl: 'https://github.com/a/b', demoUrl: null, extraUrl: null, notes: '' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.get).not.toHaveBeenCalled();
  });

  it('an ACADEMIC admin previews and downloads, but never submits without an attendance', async () => {
    const { svc } = projectsService(null);
    const dto = await svc.forAttendee(academic, 'gdg-assiut');
    expect(dto).toMatchObject({ attendee: false, open: false, enabled: true, maxScore: 100, data: { name: 'mlops-mena.pdf' } });
    expect(await svc.dataFile(academic, 'gdg-assiut')).toMatchObject({ filename: 'mlops-mena.pdf', contentType: 'application/pdf' });
    await expect(svc.submit(academic, 'gdg-assiut', { repoUrl: 'https://github.com/a/b', demoUrl: null, extraUrl: null, notes: '' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('an attendee downloads the data and submits before the deadline', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-15T00:00:00Z'));
    try {
      const { svc } = projectsService({ id: 'att1', project: null });
      expect((await svc.dataFile(student, 'gdg-assiut')).body.length).toBeGreaterThan(0);
      const s = await svc.submit(student, 'gdg-assiut', { repoUrl: 'https://github.com/a/b', demoUrl: 'https://t.me/bot', extraUrl: null, notes: '' });
      expect(s).toMatchObject({ status: 'SUBMITTED', repoUrl: 'https://github.com/a/b' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('submission closes after the deadline and after grading; a request for changes reopens it', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-25T00:00:00Z'));
    try {
      const input = { repoUrl: 'https://github.com/a/b', demoUrl: null, extraUrl: null, notes: '' };
      await expect(projectsService({ id: 'att1', project: null }).svc.submit(student, 'gdg-assiut', input)).rejects.toMatchObject({ response: { code: 'PROJECT_CLOSED' } });
      await expect(projectsService({ id: 'att1', project: { id: 's1', status: 'GRADED' } }).svc.submit(student, 'gdg-assiut', input)).rejects.toMatchObject({ response: { code: 'PROJECT_GRADED' } });
      const reopened = projectsService({ id: 'att1', project: { id: 's1', status: 'CHANGES_REQUESTED' } });
      reopened.prisma.eventProjectSubmission.updateMany.mockResolvedValue({ count: 1 });
      reopened.prisma.eventProjectSubmission.findUniqueOrThrow = jest.fn().mockResolvedValue({ id: 's1', ...input, status: 'SUBMITTED', rubricScores: {}, score: null, feedback: 'x', submittedAt: new Date(), gradedAt: null });
      expect(await reopened.svc.submit(student, 'gdg-assiut', input)).toMatchObject({ status: 'SUBMITTED' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('an event outside /events is not found', async () => {
    const { svc, prisma } = projectsService(null);
    prisma.liveEvent.findUnique.mockResolvedValue({ ...event, inEvents: false });
    await expect(svc.forAttendee(academic, 'gdg-assiut')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('download file names are safe in the header', () => {
    expect(asciiFilename('بيانات "x".pdf')).toBe('______ _x_.pdf');
  });
});

describe('event certificate PDF', () => {
  it('renders both designs with the event as the subject', async () => {
    for (const kind of ['ATTENDANCE', 'COMPLETION'] as const) {
      const data = EventCertificatesService.pdfData(
        { kind, serial: 'MMA-2026-7KQ4XM2P', nameOnCertificate: 'Test Person', eventTitleEn: event.titleEn, trackNames: [], issuedAt: new Date('2026-12-11T10:00:00Z') },
        event as any,
        'https://academy.test/en/certificates/MMA-2026-7KQ4XM2P',
      );
      expect(data.courseDescription).toBe(
        kind === 'ATTENDANCE'
          ? 'For attending the GDG Assiut hands-on workshop, 10 December 2026, Badr University in Assiut.'
          : 'For completing the final project of the GDG Assiut hands-on workshop, 10 December 2026, Badr University in Assiut.',
      );
      const pdf = await renderCertificatePdf(data);
      expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(100_000);
    }
  });
});
