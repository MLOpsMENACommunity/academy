import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../common/decorators';
import { CommunityEventsService, newCheckInCode } from './community-events.service';

const user = { id: 'u1', role: 'STUDENT' } as AuthUser;
const form = { fullName: 'Aya Salama', headline: 'ML engineer', linkedinUrl: '', tracks: '' };

function event(over: Record<string, unknown> = {}) {
  return {
    id: 'e1',
    slug: 'gdg-assiut',
    status: 'PUBLISHED',
    inEvents: true,
    checkInCode: 'ABCDEFGHJK',
    checkInOpensAt: null,
    checkInClosesAt: null,
    // Started 30 minutes ago, 4 hours long: inside the default window.
    startsAt: new Date(Date.now() - 30 * 60_000),
    durationMin: 240,
    tracks: [],
    ...over,
  };
}

function setup(e: Record<string, unknown> | null, existing: Record<string, unknown> | null = null) {
  const saved = { fullName: 'Aya Salama', headline: 'ML engineer', linkedinUrl: null, tracks: [], photoKey: null, source: 'CHECK_IN', checkedInAt: new Date(), updatedAt: new Date() };
  const prisma = {
    liveEvent: { findUnique: jest.fn().mockResolvedValue(e) },
    eventAttendance: { findUnique: jest.fn().mockResolvedValue(existing), upsert: jest.fn().mockResolvedValue(saved) },
  };
  const audit = { log: jest.fn() };
  const storage = { put: jest.fn(), delete: jest.fn() };
  const svc = new CommunityEventsService(prisma as never, {} as never, storage as never, audit as never);
  return { svc, prisma, audit };
}

describe('community event check-in access', () => {
  it('records a first check-in with the right code inside the window', async () => {
    const { svc, prisma, audit } = setup(event());
    await svc.checkIn(user, 'gdg-assiut', { ...form, code: 'ABCDEFGHJK' });
    expect(prisma.eventAttendance.upsert).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'event.checked_in' }));
  });

  it('refuses a first check-in with a wrong code, a closed check-in or outside the window', async () => {
    for (const [e, code, expected] of [
      [event(), 'WRONG', 'CHECK_IN_INVALID_CODE'],
      [event({ checkInCode: null }), 'ABCDEFGHJK', 'CHECK_IN_INVALID_CODE'],
      [event({ startsAt: new Date(Date.now() + 5 * 3_600_000) }), 'ABCDEFGHJK', 'CHECK_IN_NOT_YET'],
      [event({ startsAt: new Date(Date.now() - 10 * 3_600_000) }), 'ABCDEFGHJK', 'CHECK_IN_CLOSED'],
    ] as const) {
      const { svc, prisma } = setup(e);
      const err = await svc.checkIn(user, 'gdg-assiut', { ...form, code }).catch((x: unknown) => x);
      expect(err).toBeInstanceOf(ForbiddenException);
      expect((err as ForbiddenException).getResponse()).toMatchObject({ code: expected });
      expect(prisma.eventAttendance.upsert).not.toHaveBeenCalled();
    }
  });

  it('requires the code field on the check-in', async () => {
    const { svc } = setup(event());
    await expect(svc.checkIn(user, 'gdg-assiut', form)).rejects.toThrow('Validation failed');
  });

  it('lets someone already checked in update their own record, even after the window', async () => {
    const { svc, prisma } = setup(event({ startsAt: new Date(Date.now() - 10 * 3_600_000) }), { id: 'a1', photoKey: null });
    await svc.checkIn(user, 'gdg-assiut', { ...form, code: 'WRONG' });
    expect(prisma.eventAttendance.upsert).toHaveBeenCalledTimes(1);
  });

  it('edits only an existing own record, without a code', async () => {
    const none = setup(event());
    await expect(none.svc.editMine(user, 'gdg-assiut', form)).rejects.toBeInstanceOf(NotFoundException);
    const some = setup(event({ checkInCode: null }), { id: 'a1', photoKey: null });
    await some.svc.editMine(user, 'gdg-assiut', form);
    expect(some.prisma.eventAttendance.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId_userId: { eventId: 'e1', userId: 'u1' } } }));
  });

  it('only knows published community events', async () => {
    for (const e of [null, event({ inEvents: false }), event({ status: 'DRAFT' })]) {
      const { svc } = setup(e);
      await expect(svc.checkIn(user, 'gdg-assiut', { ...form, code: 'ABCDEFGHJK' })).rejects.toBeInstanceOf(NotFoundException);
    }
  });

  it('makes codes that are easy to type', () => {
    const code = newCheckInCode();
    expect(code).toMatch(/^[A-HJKMNP-Z2-9]{10}$/);
  });
});
