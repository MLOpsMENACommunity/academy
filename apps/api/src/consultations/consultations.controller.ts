import { Body, Controller, Delete, Get, Header, HttpCode, Param, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  adminConsultantSchema,
  consultantApplicationSchema,
  consultantDecisionSchema,
  expertCouponInputSchema,
  expertListingSchema,
  type ConsultantApplicationInput,
  type ConsultantDecisionInput,
  type CouponInput,
  type ExpertListingInput,
  adminConsultationsQuerySchema,
  consultantSettingsSchema,
  consultationCancelSchema,
  consultationCouponInputSchema,
  consultationQuoteSchema,
  type ConsultationCouponDto,
  type ConsultationCouponInput,
  type ConsultationQuoteDto,
  type ConsultationQuoteInput,
  consultationRejectSchema,
  consultationRequestStatusSchema,
  type ConsultationRequestStatusInput,
  consultationSlotsQuerySchema,
  consultationTimeSchema,
  type AdminConsultantInput,
  type ConsultantSettingsInput,
  type ConsultationCancelInput,
  type ConsultationRejectInput,
  type ConsultationTimeInput,
} from '@academy/shared';
import type { Response } from 'express';
import type { z } from 'zod';
import { AdminCan, CurrentUser, Public, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { MAX_UPLOAD_BYTES } from '../storage/file-type';
import { ConsultationCouponsService } from './consultation-coupons.service';
import { ConsultationsService } from './consultations.service';

/** The experts and their open times (public), and the signed-in student's paid calls. */
@ApiTags('consultations')
@Controller('consultations')
export class ConsultationsController {
  constructor(private readonly consultations: ConsultationsService) {}

  @Public()
  @Get('experts')
  experts() {
    return this.consultations.consultants();
  }

  @Public()
  @Get('experts/:slug')
  expert(@Param('slug') slug: string) {
    return this.consultations.consultant(slug);
  }

  /** What a student sees before paying. Not edge-cached: open times change with every booking. */
  @Public()
  @Get('experts/:slug/slots')
  @Header('Cache-Control', 'private, no-store')
  slots(@Param('slug') slug: string, @Query(new ZodPipe(consultationSlotsQuerySchema)) q: z.infer<typeof consultationSlotsQuerySchema>) {
    return this.consultations.slots(slug, q.duration);
  }

  /** How to pay (the wallets set in Settings). */
  @Get('payment')
  payment() {
    return this.consultations.payment();
  }

  /** Pays for a call: the transfer screenshot (`screenshot`) and the form fields, for the academy to review. */
  @Post('experts/:slug/purchases')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('screenshot', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 10 } }))
  purchase(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Body() body: Record<string, unknown>, @UploadedFile() file?: Express.Multer.File) {
    return this.consultations.purchase(user, slug, body, file);
  }

  /** Asks for a consultation that is invoiced by hand (e.g. for a company): no payment on the site. */
  /** The price with a promo code, before paying. */
  @Post('experts/:slug/quote')
  @HttpCode(200)
  // Low on purpose: codes must not be guessable by trying many.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  quote(@Param('slug') slug: string, @Body(new ZodPipe(consultationQuoteSchema)) body: ConsultationQuoteInput): Promise<ConsultationQuoteDto> {
    return this.consultations.quote(slug, body);
  }

  @Post('experts/:slug/requests')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  request(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Body() body: unknown) {
    return this.consultations.request(user, slug, body);
  }

  @Get('bookings')
  mine(@CurrentUser() user: AuthUser) {
    return this.consultations.myBookings(user);
  }

  @Get('bookings/:id')
  one(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.consultations.mine(user, id);
  }

  /** The open times for one of my paid calls (to book, or to move it). */
  @Get('bookings/:id/slots')
  @Header('Cache-Control', 'private, no-store')
  bookingSlots(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.consultations.myOpenTimes(user, id);
  }

  /** Once the payment is approved: book one of the open times. */
  @Post('bookings/:id/book')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  book(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationTimeSchema)) body: ConsultationTimeInput) {
    return this.consultations.book(user, id, body.startsAt);
  }

  /** Paid calls aren't refunded: a booked call may move, once, up to 24 hours before. */
  @Post('bookings/:id/reschedule')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  reschedule(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationTimeSchema)) body: ConsultationTimeInput) {
    return this.consultations.reschedule(user, id, body.startsAt);
  }

  /** Google sends the expert back here after they allow calendar access (the URL is registered in Google Cloud). */
  @Get('google/callback')
  async googleCallback(@CurrentUser() user: AuthUser, @Query() q: Record<string, string | undefined>, @Res() res: Response) {
    res.redirect(303, await this.consultations.googleCallback(user, q.code, q.state, q.error));
  }

  /** For the student or the expert of a booked call. */
  @Get('bookings/:id/calendar.ics')
  async ics(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response) {
    const body = await this.consultations.ics(user, id);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="consultation.ics"');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(body);
  }
}

/**
 * The expert's own page: their bookings, hours, link and prices, and Google Calendar. Any signed-in
 * account whose speaker profile was set up for consultations (some experts are admins); others get 404.
 */
@ApiTags('consultations')
@Controller('consultations/expert')
export class ExpertConsultationsController {
  constructor(
    private readonly consultations: ConsultationsService,
    private readonly coupons: ConsultationCouponsService,
  ) {}

  /** Before consultations are set up: may I ask to offer them, and where my request stands. */
  @Get('application')
  eligibility(@CurrentUser() user: AuthUser) {
    return this.consultations.eligibility(user.id);
  }

  /** A speaker asks to offer consultations; the speakers team approves or denies it. */
  @Post('application')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  apply(@CurrentUser() user: AuthUser, @Body(new ZodPipe(consultantApplicationSchema)) body: ConsultantApplicationInput) {
    return this.consultations.apply(user.id, body.message);
  }

  /** An approved expert shows or hides themselves on the consultations page. */
  @Put('listing')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  listing(@CurrentUser() user: AuthUser, @Body(new ZodPipe(expertListingSchema)) body: ExpertListingInput) {
    return this.consultations.setListing(user.id, body.enabled);
  }

  /** The approved expert's own promo codes: for their calls only. */
  @Get('coupons')
  async listCoupons(@CurrentUser() user: AuthUser): Promise<ConsultationCouponDto[]> {
    const p = await this.consultations.ownApprovedProfile(user.id);
    return this.coupons.list(p.id);
  }

  @Post('coupons')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async createCoupon(@CurrentUser() user: AuthUser, @Body(new ZodPipe(expertCouponInputSchema)) body: CouponInput): Promise<ConsultationCouponDto> {
    const p = await this.consultations.ownApprovedProfile(user.id);
    return this.coupons.createForExpert(p.id, body, user.id);
  }

  @Put('coupons/:id')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async updateCoupon(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(expertCouponInputSchema)) body: CouponInput): Promise<ConsultationCouponDto> {
    const p = await this.consultations.ownApprovedProfile(user.id);
    return this.coupons.updateForExpert(p.id, id, body, user.id);
  }

  @Delete('coupons/:id')
  @HttpCode(204)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async deleteCoupon(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    const p = await this.consultations.ownApprovedProfile(user.id);
    await this.coupons.deleteForExpert(p.id, id, user.id);
  }

  @Get()
  overview(@CurrentUser() user: AuthUser) {
    return this.consultations.expertOverview(user.id);
  }

  @Put('settings')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  settings(@CurrentUser() user: AuthUser, @Body(new ZodPipe(consultantSettingsSchema)) body: ConsultantSettingsInput) {
    return this.consultations.updateExpertSettings(user.id, body);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationCancelSchema)) body: ConsultationCancelInput) {
    return this.consultations.expertCancel(user.id, id, body.reason);
  }

  @Post('google/connect')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  googleConnect(@CurrentUser() user: AuthUser) {
    return this.consultations.googleConnectUrl(user.id);
  }

  @Delete('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  googleDisconnect(@CurrentUser() user: AuthUser) {
    return this.consultations.googleDisconnect(user.id);
  }
}

/** Admin → Consultations: who is listed (speakers team) and bookings and payments (finance). */
@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin/consultations')
export class AdminConsultationsController {
  constructor(private readonly consultations: ConsultationsService) {}

  @Get('experts')
  @AdminCan('SPEAKERS')
  experts() {
    return this.consultations.adminConsultants();
  }

  @Put('experts/:instructorId')
  @AdminCan('SPEAKERS')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  upsert(@CurrentUser() user: AuthUser, @Param('instructorId') instructorId: string, @Body(new ZodPipe(adminConsultantSchema)) body: AdminConsultantInput) {
    return this.consultations.upsertConsultant(user, instructorId, body);
  }

  /** Approve or deny a speaker's request to offer consultations (or stop an approved expert). */
  @Post('experts/:instructorId/decision')
  @AdminCan('SPEAKERS')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  decide(@CurrentUser() user: AuthUser, @Param('instructorId') instructorId: string, @Body(new ZodPipe(consultantDecisionSchema)) body: ConsultantDecisionInput) {
    return this.consultations.decide(user, instructorId, body);
  }

  @Get('bookings')
  @AdminCan('FINANCE')
  bookings(@Query(new ZodPipe(adminConsultationsQuerySchema)) q: z.infer<typeof adminConsultationsQuerySchema>) {
    return this.consultations.adminBookings(q.status);
  }

  @Get('requests')
  @AdminCan('FINANCE')
  requests() {
    return this.consultations.adminRequests();
  }

  @Post('requests/:id/status')
  @AdminCan('FINANCE')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  requestStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationRequestStatusSchema)) body: ConsultationRequestStatusInput) {
    return this.consultations.setRequestStatus(user, id, body.status);
  }

  @Get('bookings/:id/screenshot')
  @AdminCan('FINANCE')
  screenshot(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.consultations.screenshotUrl(user, id);
  }

  @Post('bookings/:id/approve')
  @AdminCan('FINANCE')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  approve(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.consultations.approve(user, id);
  }

  @Post('bookings/:id/reject')
  @AdminCan('FINANCE')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  reject(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationRejectSchema)) body: ConsultationRejectInput) {
    return this.consultations.reject(user, id, body.reason);
  }

  @Post('bookings/:id/cancel')
  @AdminCan('FINANCE')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  cancel(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationCancelSchema)) body: ConsultationCancelInput) {
    return this.consultations.adminCancel(user, id, body.reason);
  }
}

/** Admin → Consultations → Promo codes: for one expert or for every expert (finance). */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('FINANCE')
@Controller('admin/consultations/coupons')
export class AdminConsultationCouponsController {
  constructor(private readonly coupons: ConsultationCouponsService) {}

  @Get()
  list(): Promise<ConsultationCouponDto[]> {
    return this.coupons.list();
  }

  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(consultationCouponInputSchema)) body: ConsultationCouponInput): Promise<ConsultationCouponDto> {
    return this.coupons.create(body, user.id);
  }

  @Put(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(consultationCouponInputSchema)) body: ConsultationCouponInput): Promise<ConsultationCouponDto> {
    return this.coupons.update(id, body, user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.coupons.delete(id, user.id);
  }
}
