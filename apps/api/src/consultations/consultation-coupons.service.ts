import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CONSULTATION_MAX_EXPERT_COUPONS, couponDiscount, couponState, type ConsultationCouponDto, type ConsultationCouponInput, type CouponInput } from '@academy/shared';
import { Prisma, type ConsultationCoupon } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

/** Bookings that count towards a code's limit: all but rejected or cancelled (refunded) ones. */
const COUNTED: Prisma.ConsultationBookingWhereInput = { status: { notIn: ['REJECTED', 'CANCELLED'] } };

function couponError(code: string, message: string): BadRequestException {
  return new BadRequestException({ code, message });
}

type WithExpert = ConsultationCoupon & { consultant: { instructorId: string; instructor: { name: string } } | null };

/**
 * Consultation promo codes (FEATURES.md, Consultations): for one expert or for every expert,
 * managed by FINANCE in Admin → Consultations → Promo codes. The student types one at the payment
 * step; the discount is fixed on the booking when they pay, so a later edit never changes it.
 */
@Injectable()
export class ConsultationCouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * The code for this expert's call at `price` EGP, and what it takes off. Throws a COUPON_* error
   * the web app translates. Pass a transaction to count uses consistently with the booking it makes.
   */
  async resolve(db: Prisma.TransactionClient, consultantId: string, code: string, price: number, now = new Date()): Promise<{ coupon: ConsultationCoupon; discount: number }> {
    const coupon = await db.consultationCoupon.findUnique({ where: { code } });
    if (!coupon || (coupon.consultantId !== null && coupon.consultantId !== consultantId)) {
      throw couponError('COUPON_NOT_FOUND', 'This code isn’t valid for this expert');
    }
    const used = await db.consultationBooking.count({ where: { couponId: coupon.id, ...COUNTED } });
    const state = couponState(coupon, used, now);
    if (state === 'OFF') throw couponError('COUPON_OFF', 'This code is no longer valid');
    if (state === 'EXPIRED') throw couponError('COUPON_EXPIRED', 'This code has expired');
    if (state === 'SCHEDULED') throw couponError('COUPON_NOT_STARTED', 'This code isn’t valid yet');
    if (state === 'USED_UP') throw couponError('COUPON_USED_UP', 'This code has been used the maximum number of times');
    const discount = couponDiscount(price, coupon.discountType, coupon.value);
    if (discount <= 0) throw couponError('COUPON_NO_DISCOUNT', 'This code gives no discount on this call');
    return { coupon, discount };
  }

  /** Serialises uses of one code, so parallel payments can't go past its limit. */
  async lock(tx: Prisma.TransactionClient, code: string): Promise<void> {
    await tx.$queryRaw`SELECT "id" FROM "ConsultationCoupon" WHERE "code" = ${code} FOR UPDATE`;
  }

  /** All codes (admins), or one expert's own (their page: only codes for their calls). */
  async list(consultantId?: string): Promise<ConsultationCouponDto[]> {
    const coupons = await this.prisma.consultationCoupon.findMany({
      where: consultantId ? { consultantId } : {},
      include: { consultant: { select: { instructorId: true, instructor: { select: { name: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
    if (!coupons.length) return [];
    const ids = coupons.map((c) => c.id);
    const [used, paid] = await Promise.all([
      this.prisma.consultationBooking.groupBy({ by: ['couponId'], where: { couponId: { in: ids }, ...COUNTED }, _count: { _all: true } }),
      this.prisma.consultationBooking.groupBy({ by: ['couponId'], where: { couponId: { in: ids }, status: { in: ['PAID', 'CONFIRMED'] } }, _count: { _all: true } }),
    ]);
    const usedBy = new Map(used.map((r) => [r.couponId, r._count._all]));
    const paidBy = new Map(paid.map((r) => [r.couponId, r._count._all]));
    return coupons.map((c) => this.toDto(c, usedBy.get(c.id) ?? 0, paidBy.get(c.id) ?? 0));
  }

  private toDto(c: WithExpert, used: number, paid: number): ConsultationCouponDto {
    return {
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      maxUses: c.maxUses,
      used,
      enrolled: paid,
      startsAt: c.startsAt?.toISOString() ?? null,
      endsAt: c.endsAt?.toISOString() ?? null,
      active: c.active,
      note: c.note,
      state: couponState(c, used),
      createdAt: c.createdAt.toISOString(),
      instructorId: c.consultant?.instructorId ?? null,
      expertName: c.consultant?.instructor.name ?? null,
      createdByExpert: c.createdByExpert,
    };
  }

  /** The expert's consultant profile for a code scoped to them (null = every expert). */
  private async consultantId(instructorId: string | null): Promise<string | null> {
    if (instructorId === null) return null;
    const p = await this.prisma.consultantProfile.findUnique({ where: { instructorId }, select: { id: true } });
    if (!p) throw couponError('EXPERT_NOT_FOUND', 'Set this speaker up as an expert first');
    return p.id;
  }

  async create(input: ConsultationCouponInput, actorId: string): Promise<ConsultationCouponDto> {
    const { instructorId, ...fields } = input;
    const consultantId = await this.consultantId(instructorId);
    try {
      const c = await this.prisma.consultationCoupon.create({ data: { ...fields, consultantId } });
      await this.audit.log({ actorId, action: 'consultation_coupon.created', entityType: 'ConsultationCoupon', entityId: c.id, metadata: { code: c.code, consultantId } });
      return this.one(c.id);
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  async update(id: string, input: ConsultationCouponInput, actorId: string): Promise<ConsultationCouponDto> {
    const existing = await this.prisma.consultationCoupon.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new NotFoundException('Promo code not found');
    const { instructorId, ...fields } = input;
    const consultantId = await this.consultantId(instructorId);
    try {
      const c = await this.prisma.consultationCoupon.update({ where: { id }, data: { ...fields, consultantId } });
      await this.audit.log({ actorId, action: 'consultation_coupon.updated', entityType: 'ConsultationCoupon', entityId: c.id, metadata: { code: c.code, consultantId, active: c.active } });
      return this.one(c.id);
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  /** Deletes a code nobody has used; one that was used can only be switched off (kept for records). */
  async delete(id: string, actorId: string): Promise<void> {
    const existing = await this.prisma.consultationCoupon.findUnique({ where: { id }, select: { code: true, _count: { select: { bookings: true } } } });
    if (!existing) throw new NotFoundException('Promo code not found');
    if (existing._count.bookings > 0) throw new ConflictException({ code: 'COUPON_IN_USE', message: 'This code has been used. Switch it off instead.' });
    await this.prisma.consultationCoupon.delete({ where: { id } });
    await this.audit.log({ actorId, action: 'consultation_coupon.deleted', entityType: 'ConsultationCoupon', entityId: id, metadata: { code: existing.code } });
  }

  // ------------------------------------------------------------ the expert's own codes

  /** A code made on the expert's page: for their calls only, at most CONSULTATION_MAX_EXPERT_COUPONS. */
  async createForExpert(consultantId: string, input: CouponInput, actorId: string): Promise<ConsultationCouponDto> {
    const count = await this.prisma.consultationCoupon.count({ where: { consultantId } });
    if (count >= CONSULTATION_MAX_EXPERT_COUPONS) {
      throw new ConflictException({ code: 'TOO_MANY_COUPONS', message: `You can keep up to ${CONSULTATION_MAX_EXPERT_COUPONS} promo codes. Delete or reuse one.` });
    }
    try {
      const c = await this.prisma.consultationCoupon.create({ data: { ...input, consultantId, createdByExpert: true } });
      await this.audit.log({ actorId, action: 'consultation_coupon.created', entityType: 'ConsultationCoupon', entityId: c.id, metadata: { code: c.code, consultantId, byExpert: true } });
      return this.one(c.id, consultantId);
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  /** The expert edits any code for their calls (also ones an admin made for them); never others'. */
  async updateForExpert(consultantId: string, id: string, input: CouponInput, actorId: string): Promise<ConsultationCouponDto> {
    const existing = await this.prisma.consultationCoupon.findFirst({ where: { id, consultantId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Promo code not found');
    try {
      const c = await this.prisma.consultationCoupon.update({ where: { id }, data: input });
      await this.audit.log({ actorId, action: 'consultation_coupon.updated', entityType: 'ConsultationCoupon', entityId: c.id, metadata: { code: c.code, consultantId, active: c.active, byExpert: true } });
      return this.one(c.id, consultantId);
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  async deleteForExpert(consultantId: string, id: string, actorId: string): Promise<void> {
    const existing = await this.prisma.consultationCoupon.findFirst({ where: { id, consultantId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Promo code not found');
    await this.delete(id, actorId);
  }

  private async one(id: string, consultantId?: string): Promise<ConsultationCouponDto> {
    const dto = (await this.list(consultantId)).find((x) => x.id === id);
    if (!dto) throw new NotFoundException('Promo code not found');
    return dto;
  }

  private duplicate(err: unknown): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return new ConflictException({ code: 'COUPON_CODE_TAKEN', message: 'This code is already in use' });
    }
    return err;
  }
}
