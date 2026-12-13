import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import {
  EVENT_PROJECT_STATUSES,
  eventProjectGradeSchema,
  eventProjectSubmitSchema,
  issueEventCertificatesSchema,
  revokeCertificateSchema,
  type EventProjectGradeInput,
  type EventProjectStatus,
  type EventProjectSubmitInput,
  type IssueEventCertificatesInput,
  type RevokeCertificateInput,
} from '@academy/shared';
import type { Response } from 'express';
import { AdminCan, CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { EventCertificatesService } from './event-certificates.service';
import { asciiFilename, EventProjectsService } from './event-projects.service';

function sendCsv(res: Response, name: string, csv: string): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(csv);
}

function statusFilter(raw: string | undefined): EventProjectStatus | undefined {
  if (!raw) return undefined;
  if (!(EVENT_PROJECT_STATUSES as readonly string[]).includes(raw)) throw new BadRequestException('Unknown status');
  return raw as EventProjectStatus;
}

/** Attendees: the event's final project (brief, rubric, data file, submission). Signed in; attendees and ACADEMIC admins only. */
@ApiTags('events')
@Controller('events')
export class EventProjectsController {
  constructor(private readonly projects: EventProjectsService) {}

  @Get(':slug/project')
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: AuthUser, @Param('slug') slug: string) {
    return this.projects.forAttendee(user, slug);
  }

  @Put(':slug/project')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  submit(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Body(new ZodPipe(eventProjectSubmitSchema)) body: EventProjectSubmitInput) {
    return this.projects.submit(user, slug, body);
  }

  @Get(':slug/project/data')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async data(@CurrentUser() user: AuthUser, @Param('slug') slug: string, @Res() res: Response): Promise<void> {
    const f = await this.projects.dataFile(user, slug);
    res.setHeader('Content-Type', f.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${asciiFilename(f.filename)}"; filename*=UTF-8''${encodeURIComponent(f.filename)}`);
    res.setHeader('Content-Length', String(f.body.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(f.body);
  }
}

/** Admin → Events → event → Certificates and Projects. */
@ApiTags('admin')
@Roles('ADMIN')
@AdminCan('ACADEMIC')
@Controller('admin')
export class AdminEventCertificatesController {
  constructor(
    private readonly certificates: EventCertificatesService,
    private readonly projects: EventProjectsService,
  ) {}

  @Get('events/:id/certificates')
  roster(@Param('id') id: string) {
    return this.certificates.roster(id);
  }

  @Post('events/:id/certificates')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  issue(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(issueEventCertificatesSchema)) body: IssueEventCertificatesInput) {
    return this.certificates.issueBulk(id, body, user);
  }

  @Get('events/:id/certificates.csv')
  async rosterCsv(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response): Promise<void> {
    sendCsv(res, 'event-certificates', await this.certificates.rosterCsv(id, user));
  }

  @Post('event-certificates/:id/revoke')
  @HttpCode(204)
  async revoke(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(revokeCertificateSchema)) body: RevokeCertificateInput): Promise<void> {
    await this.certificates.revoke(id, body.reason, user);
  }

  @Post('event-certificates/:id/reissue')
  @HttpCode(204)
  async reissue(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<void> {
    await this.certificates.reissue(id, user);
  }

  @Get('events/:id/projects')
  @Header('Cache-Control', 'private, no-store')
  projectsList(@Param('id') id: string, @Query('status') status?: string) {
    return this.projects.list(id, statusFilter(status));
  }

  @Get('events/:id/projects.csv')
  async projectsCsv(@CurrentUser() user: AuthUser, @Param('id') id: string, @Res() res: Response, @Query('status') status?: string): Promise<void> {
    sendCsv(res, 'event-projects', await this.projects.csv(id, statusFilter(status), user));
  }

  @Post('event-projects/:id/grade')
  @HttpCode(200)
  grade(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body(new ZodPipe(eventProjectGradeSchema)) body: EventProjectGradeInput) {
    return this.projects.grade(id, body, user);
  }
}
