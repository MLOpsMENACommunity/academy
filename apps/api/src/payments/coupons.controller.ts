import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { applyCouponSchema, couponInputSchema, siteCouponInputSchema, type AdminCouponDto, type ApplyCouponInput, type AppliedCouponDto, type CouponInput } from '@academy/shared';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { CouponsService } from './coupons.service';

/** The student's coupon at the payment step of their own application. */
@ApiTags('payments')
@Controller('me/applications/:id/coupon')
export class MyCouponController {
  constructor(private readonly coupons: CouponsService) {}

  @Post()
  @HttpCode(200)
  // Low on purpose: codes must not be guessable by trying many.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  apply(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(applyCouponSchema)) body: ApplyCouponInput): Promise<AppliedCouponDto> {
    return this.coupons.apply(user.id, id, body.code);
  }

  @Delete()
  @HttpCode(204)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.coupons.remove(user.id, id);
  }
}

/** Admin → Courses → {course} → Coupons. */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('FINANCE')
@Controller('admin/courses/:id/coupons')
export class AdminCouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  list(@Param('id') id: string): Promise<AdminCouponDto[]> {
    return this.coupons.list(id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(couponInputSchema)) body: CouponInput): Promise<AdminCouponDto> {
    return this.coupons.create(id, body, user.id);
  }

  @Put(':couponId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('couponId') couponId: string,
    @Body(new ZodPipe(couponInputSchema)) body: CouponInput,
  ): Promise<AdminCouponDto> {
    return this.coupons.update(id, couponId, body, user.id);
  }

  @Delete(':couponId')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('couponId') couponId: string): Promise<void> {
    await this.coupons.delete(id, couponId, user.id);
  }
}

/** Admin → Payments → Site-wide codes: one code for every paid course (percentage only). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('FINANCE')
@Controller('admin/coupons')
export class AdminSiteCouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  list(): Promise<AdminCouponDto[]> {
    return this.coupons.list(null);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(siteCouponInputSchema)) body: CouponInput): Promise<AdminCouponDto> {
    return this.coupons.create(null, body, user.id);
  }

  @Put(':couponId')
  update(@CurrentUser() user: AuthUser, @Param('couponId') couponId: string, @Body(new ZodPipe(siteCouponInputSchema)) body: CouponInput): Promise<AdminCouponDto> {
    return this.coupons.update(null, couponId, body, user.id);
  }

  @Delete(':couponId')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('couponId') couponId: string): Promise<void> {
    await this.coupons.delete(null, couponId, user.id);
  }
}
