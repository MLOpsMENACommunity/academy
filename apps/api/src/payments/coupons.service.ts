import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  COUPON_RELEASED_STATUSES,
  couponDiscount,
  courseTakesPayments,
  PAYMENTS_PAUSED_ERROR,
  couponState,
  type AdminCouponDto,
  type AppliedCouponDto,
  type CouponInput,
} from '@academy/shared';
import { Prisma, type Coupon } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

/** Statuses in which the student may still add, change or remove a coupon (before any payment). */
const PAYABLE = ['AWAITING_PAYMENT', 'PAYMENT_REJECTED'] as const;

/** Redemptions that count towards a coupon's limit: every application except withdrawn or rejected ones. */
const COUNTED: Prisma.CouponRedemptionWhereInput = { application: { status: { notIn: [...COUPON_RELEASED_STATUSES] } } };

function couponError(code: string, message: string): BadRequestException {
  return new BadRequestException({ code, message });
}

/**
 * Course coupons (FEATURES.md 4.5). Admins manage them per course; a student applies one to their
 * own application at the payment step. The discount is fixed on the application when applied, so
 * a later edit of the coupon never changes what an applied student owes.
 */
@Injectable()
export class CouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ amount due

  /** The course price less the application's coupon (never below 1 when there is a price). */
  async amountDue(applicationId: string, price: number, db: Prisma.TransactionClient = this.prisma): Promise<{ amount: number; coupon: AppliedCouponDto | null }> {
    const r = await db.couponRedemption.findUnique({ where: { applicationId }, select: { discount: true, coupon: { select: { code: true } } } });
    if (!r) return { amount: price, coupon: null };
    return { amount: Math.max(price - r.discount, price > 0 ? 1 : 0), coupon: { code: r.coupon.code, discount: r.discount } };
  }

  /** Whether the course (or the whole site) has a coupon a student could use now (shows the coupon field). */
  async anyAvailable(courseId: string): Promise<boolean> {
    const coupons = await this.prisma.coupon.findMany({
      where: { AND: [{ OR: [{ courseId }, { courseId: null }] }, { OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }], active: true },
      select: { id: true, active: true, startsAt: true, endsAt: true, maxUses: true },
    });
    if (!coupons.length) return false;
    const used = await this.usedCounts(coupons.map((c) => c.id));
    return coupons.some((c) => couponState(c, used.get(c.id) ?? 0) === 'ACTIVE');
  }

  private async usedCounts(couponIds: string[], db: Prisma.TransactionClient = this.prisma, exceptApplicationId?: string) {
    const rows = await db.couponRedemption.groupBy({
      by: ['couponId'],
      where: { couponId: { in: couponIds }, ...COUNTED, ...(exceptApplicationId ? { applicationId: { not: exceptApplicationId } } : {}) },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.couponId, r._count._all]));
  }

  // ------------------------------------------------------------------ student

  private async payableApplication(userId: string, applicationId: string) {
    const app = await this.prisma.application.findFirst({
      where: { id: applicationId, userId },
      select: { id: true, status: true, courseId: true, course: { select: { type: true, status: true, price: true } } },
    });
    if (!app) throw new NotFoundException('Application not found');
    if (app.course.type !== 'PAID') throw couponError('NOT_PAID', 'This course is free');
    if (!(PAYABLE as readonly string[]).includes(app.status)) {
      throw new ConflictException({ code: 'NOT_AWAITING_PAYMENT', message: 'This application is not awaiting payment' });
    }
    if (!courseTakesPayments(app.course.status)) throw new ConflictException(PAYMENTS_PAUSED_ERROR);
    // A Fawry reference already issued for the old amount: changing the price now could leave it unpaid or wrong.
    const pending = await this.prisma.cardCheckout.count({ where: { applicationId, status: 'PENDING' } });
    if (pending) throw new ConflictException({ code: 'COUPON_LOCKED', message: 'A Fawry payment is waiting: the coupon can’t be changed now' });
    return app;
  }

  async apply(userId: string, applicationId: string, code: string): Promise<AppliedCouponDto> {
    const app = await this.payableApplication(userId, applicationId);
    const result = await this.prisma.$transaction(async (tx) => {
      // The course's own code first, then a site-wide one with the same code.
      const coupon =
        (await tx.coupon.findUnique({ where: { courseId_code: { courseId: app.courseId, code } } })) ??
        (await tx.coupon.findFirst({ where: { courseId: null, code } }));
      if (!coupon) throw couponError('COUPON_NOT_FOUND', 'This code isn’t valid for this course');
      // One application at a time per coupon, so two students can't both take its last use.
      await tx.$queryRaw`SELECT "id" FROM "Coupon" WHERE "id" = ${coupon.id} FOR UPDATE`;
      const used = (await this.usedCounts([coupon.id], tx, applicationId)).get(coupon.id) ?? 0;
      const state = couponState(coupon, used);
      if (state === 'OFF') throw couponError('COUPON_OFF', 'This code is no longer valid');
      if (state === 'EXPIRED') throw couponError('COUPON_EXPIRED', 'This code has expired');
      if (state === 'SCHEDULED') throw couponError('COUPON_NOT_STARTED', 'This code isn’t valid yet');
      if (state === 'USED_UP') throw couponError('COUPON_USED_UP', 'This code has been used the maximum number of times');
      const discount = couponDiscount(app.course.price, coupon.discountType, coupon.value);
      if (discount <= 0) throw couponError('COUPON_NO_DISCOUNT', 'This code gives no discount on this course');
      await tx.couponRedemption.upsert({
        where: { applicationId },
        create: { applicationId, couponId: coupon.id, discount },
        update: { couponId: coupon.id, discount, createdAt: new Date() },
      });
      return { coupon, discount };
    });
    await this.audit.log({
      actorId: userId,
      action: 'coupon.applied',
      entityType: 'Application',
      entityId: applicationId,
      metadata: { couponId: result.coupon.id, discount: result.discount },
    });
    return { code: result.coupon.code, discount: result.discount };
  }

  async remove(userId: string, applicationId: string): Promise<void> {
    await this.payableApplication(userId, applicationId);
    const { count } = await this.prisma.couponRedemption.deleteMany({ where: { applicationId } });
    if (count) await this.audit.log({ actorId: userId, action: 'coupon.removed', entityType: 'Application', entityId: applicationId });
  }

  // ------------------------------------------------------------------ admin

  /** `courseId` null = the site-wide codes (Admin → Payments). */
  private async paidCourse(courseId: string | null) {
    if (courseId === null) return { id: null, type: 'PAID' as const };
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true, type: true } });
    if (!course) throw new NotFoundException('Course not found');
    return course;
  }

  async list(courseId: string | null): Promise<AdminCouponDto[]> {
    await this.paidCourse(courseId);
    const coupons = await this.prisma.coupon.findMany({ where: { courseId }, orderBy: { createdAt: 'desc' } });
    if (!coupons.length) return [];
    const ids = coupons.map((c) => c.id);
    const used = await this.usedCounts(ids);
    const enrolledRows = await this.prisma.couponRedemption.groupBy({
      by: ['couponId'],
      where: { couponId: { in: ids }, application: { status: 'ENROLLED' } },
      _count: { _all: true },
    });
    const enrolled = new Map(enrolledRows.map((r) => [r.couponId, r._count._all]));
    return coupons.map((c) => this.toDto(c, used.get(c.id) ?? 0, enrolled.get(c.id) ?? 0));
  }

  private toDto(c: Coupon, used: number, enrolled: number): AdminCouponDto {
    return {
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      maxUses: c.maxUses,
      used,
      enrolled,
      startsAt: c.startsAt?.toISOString() ?? null,
      endsAt: c.endsAt?.toISOString() ?? null,
      active: c.active,
      note: c.note,
      state: couponState(c, used),
      createdAt: c.createdAt.toISOString(),
    };
  }

  async create(courseId: string | null, input: CouponInput, actorId: string): Promise<AdminCouponDto> {
    const course = await this.paidCourse(courseId);
    if (course.type !== 'PAID') throw couponError('NOT_PAID', 'Coupons are for paid courses');
    if (courseId === null && input.discountType !== 'PERCENT') throw couponError('SITE_COUPON_PERCENT', 'A site-wide code is a percentage');
    try {
      const c = await this.prisma.coupon.create({ data: { courseId, ...input } });
      await this.audit.log({ actorId, action: 'coupon.created', entityType: 'Coupon', entityId: c.id, metadata: { courseId, code: c.code } });
      return this.toDto(c, 0, 0);
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  async update(courseId: string | null, couponId: string, input: CouponInput, actorId: string): Promise<AdminCouponDto> {
    const existing = await this.prisma.coupon.findFirst({ where: { id: couponId, courseId } });
    if (!existing) throw new NotFoundException('Coupon not found');
    if (courseId === null && input.discountType !== 'PERCENT') throw couponError('SITE_COUPON_PERCENT', 'A site-wide code is a percentage');
    try {
      const c = await this.prisma.coupon.update({ where: { id: couponId }, data: input });
      await this.audit.log({ actorId, action: 'coupon.updated', entityType: 'Coupon', entityId: c.id, metadata: { courseId, code: c.code, active: c.active } });
      const [dto] = (await this.list(courseId)).filter((x) => x.id === c.id);
      return dto!;
    } catch (err) {
      throw this.duplicate(err);
    }
  }

  /** Deletes a coupon nobody has used; one that was used can only be switched off (kept for records). */
  async delete(courseId: string | null, couponId: string, actorId: string): Promise<void> {
    const existing = await this.prisma.coupon.findFirst({ where: { id: couponId, courseId }, select: { id: true, code: true, _count: { select: { redemptions: true } } } });
    if (!existing) throw new NotFoundException('Coupon not found');
    if (existing._count.redemptions > 0) {
      throw new ConflictException({ code: 'COUPON_IN_USE', message: 'This coupon has been used. Switch it off instead.' });
    }
    await this.prisma.coupon.delete({ where: { id: couponId } });
    await this.audit.log({ actorId, action: 'coupon.deleted', entityType: 'Coupon', entityId: couponId, metadata: { courseId, code: existing.code } });
  }

  private duplicate(err: unknown): unknown {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return new ConflictException({ code: 'COUPON_CODE_TAKEN', message: 'This code is already in use here' });
    }
    return err;
  }
}
