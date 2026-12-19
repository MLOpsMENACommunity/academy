import { ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import {
  TEAM_PAYMENT_FIELDS,
  type TeamPaymentLookupDto,
  type TeamPayment,
  type TeamPaymentDetailDto,
  type TeamPaymentField,
  type TeamPaymentsImportResultDto,
  type TeamPaymentSummaryDto,
} from '@academy/shared';
import type { TeamPaymentDetail } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { ENV } from '../config/config.module';
import { decodeKey, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { TeamDataCipher } from './team-data-cipher';

const ENTITY = 'TeamPaymentDetail';

/**
 * Admin → Team payments. Details are encrypted before they reach the database and decrypted only
 * for one person at a time, on request; each such read is written to the audit log. The list and
 * the audit log never carry the details themselves.
 */
@Injectable()
export class TeamPaymentsService {
  private readonly cipher: TeamDataCipher | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) env: Env,
  ) {
    const key = env.TEAM_DATA_KEY ? decodeKey(env.TEAM_DATA_KEY) : null;
    this.cipher = key ? new TeamDataCipher(key) : null;
  }

  isEnabled(): boolean {
    return this.cipher !== null;
  }

  private need(): TeamDataCipher {
    if (!this.cipher) {
      throw new ServiceUnavailableException({ code: 'TEAM_DATA_KEY_MISSING', message: 'Team payment details are off until TEAM_DATA_KEY is set on the server' });
    }
    return this.cipher;
  }

  private summary(r: TeamPaymentDetail): TeamPaymentSummaryDto {
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      has: Object.fromEntries(TEAM_PAYMENT_FIELDS.map((f) => [f, r[f] !== null])) as Record<TeamPaymentField, boolean>,
      updatedAt: r.updatedAt.toISOString(),
    };
  }

  private sealed(cipher: TeamDataCipher, input: TeamPayment) {
    const seal = (v: string | null) => (v === null ? null : cipher.encrypt(v, input.email));
    return { name: input.name, instapay: seal(input.instapay), bank: seal(input.bank), vodafoneCash: seal(input.vodafoneCash) };
  }

  async list(): Promise<{ enabled: boolean; people: TeamPaymentSummaryDto[] }> {
    const rows = await this.prisma.teamPaymentDetail.findMany({ orderBy: { name: 'asc' } });
    return { enabled: this.isEnabled(), people: rows.map((r) => this.summary(r)) };
  }

  /** One person's details, decrypted. Logged every time. */
  async reveal(id: string, actorId: string): Promise<TeamPaymentDetailDto> {
    const cipher = this.need();
    const r = await this.prisma.teamPaymentDetail.findUnique({ where: { id } });
    if (!r) throw new NotFoundException();
    let unreadable = false;
    const open = (v: string | null) => {
      if (v === null) return null;
      const plain = cipher.decrypt(v, r.email);
      if (plain === null) unreadable = true;
      return plain;
    };
    const details = { instapay: open(r.instapay), bank: open(r.bank), vodafoneCash: open(r.vodafoneCash) };
    const out: TeamPaymentDetailDto = { ...this.summary(r), ...details, unreadable };
    await this.audit.log({ actorId, action: 'team_payment.viewed', entityType: ENTITY, entityId: r.id });
    return out;
  }

  /**
   * For the internal team site: one person's details by any of their emails, decrypted.
   * Logged like an admin view, with who looked (the site has already checked they are on the Board).
   */
  async lookup(emails: string[], viewer: string): Promise<TeamPaymentLookupDto> {
    const cipher = this.need();
    const r = await this.prisma.teamPaymentDetail.findFirst({ where: { email: { in: emails } } });
    if (!r) return { found: false };
    let unreadable = false;
    const open = (v: string | null) => {
      if (v === null) return null;
      const plain = cipher.decrypt(v, r.email);
      if (plain === null) unreadable = true;
      return plain;
    };
    const out = { found: true as const, name: r.name, instapay: open(r.instapay), bank: open(r.bank), vodafoneCash: open(r.vodafoneCash), unreadable, updatedAt: r.updatedAt.toISOString() };
    await this.audit.log({ actorId: null, action: 'team_payment.viewed', entityType: ENTITY, entityId: r.id, metadata: { via: 'internal-site', viewer } });
    return out;
  }

  /** Add a person, or replace the details of the person with this email. */
  async save(input: TeamPayment, actorId: string): Promise<TeamPaymentSummaryDto> {
    const cipher = this.need();
    const data = { ...this.sealed(cipher, input), updatedById: actorId };
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.teamPaymentDetail.findUnique({ where: { email: input.email }, select: { id: true } });
      const r = await tx.teamPaymentDetail.upsert({ where: { email: input.email }, create: { email: input.email, ...data }, update: data });
      await this.audit.log({ actorId, action: existing ? 'team_payment.updated' : 'team_payment.created', entityType: ENTITY, entityId: r.id }, tx);
      return this.summary(r);
    });
  }

  /** Edit one person by id (the email may change). */
  async update(id: string, input: TeamPayment, actorId: string): Promise<TeamPaymentSummaryDto> {
    const cipher = this.need();
    return this.prisma.$transaction(async (tx) => {
      const r0 = await tx.teamPaymentDetail.findUnique({ where: { id }, select: { id: true } });
      if (!r0) throw new NotFoundException();
      const clash = await tx.teamPaymentDetail.findFirst({ where: { email: input.email, NOT: { id } }, select: { id: true } });
      if (clash) throw new ConflictException({ code: 'TEAM_EMAIL_TAKEN', message: 'Someone else already has this email' });
      const r = await tx.teamPaymentDetail.update({ where: { id }, data: { email: input.email, ...this.sealed(cipher, input), updatedById: actorId } });
      await this.audit.log({ actorId, action: 'team_payment.updated', entityType: ENTITY, entityId: r.id }, tx);
      return this.summary(r);
    });
  }

  async remove(id: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.teamPaymentDetail.findUnique({ where: { id }, select: { id: true } });
      if (!r) throw new NotFoundException();
      await tx.teamPaymentDetail.delete({ where: { id } });
      await this.audit.log({ actorId, action: 'team_payment.deleted', entityType: ENTITY, entityId: id }, tx);
    });
  }

  /** The team directory spreadsheet, parsed in the browser: add new people, replace the details of known ones. */
  async import(rows: TeamPayment[], actorId: string): Promise<TeamPaymentsImportResultDto> {
    const cipher = this.need();
    return this.prisma.$transaction(async (tx) => {
      const known = new Set(
        (await tx.teamPaymentDetail.findMany({ where: { email: { in: rows.map((r) => r.email) } }, select: { email: true } })).map((r) => r.email),
      );
      for (const row of rows) {
        const data = { ...this.sealed(cipher, row), updatedById: actorId };
        await tx.teamPaymentDetail.upsert({ where: { email: row.email }, create: { email: row.email, ...data }, update: data });
      }
      const result = { created: rows.filter((r) => !known.has(r.email)).length, updated: rows.filter((r) => known.has(r.email)).length };
      await this.audit.log({ actorId, action: 'team_payment.imported', entityType: ENTITY, metadata: result }, tx);
      return result;
    }, { timeout: 60_000 });
  }
}
