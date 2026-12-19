import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  handleSchema,
  publicSkills,
  PUBLIC_PHOTO_MAX_BYTES,
  suggestHandle,
  type MyPublicProfileDto,
  type PublicLinkKind,
  type PublicProfileDto,
  type PublicProfileUpdate,
} from '@academy/shared';
import { Prisma, type PublicProfile } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { detectImageType } from '../storage/file-type';
import { StorageService } from '../storage/storage.service';

/** A photo version for cache keys: the random part of its storage key. */
const photoVersion = (p: Pick<PublicProfile, 'photoKey'> | null) => (p?.photoKey ? p.photoKey.split('/').pop()!.slice(0, 12) : null);

/**
 * Students' public pages. Nothing is public until the student saves the page with "Show my
 * page" on; an admin can take one page down (hiddenAt) or the whole feature off (settings).
 */
@Injectable()
export class PublicProfilesService {
  private readonly logger = new Logger(PublicProfilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  private async featureOn(): Promise<boolean> {
    return (await this.settings.get()).publicProfiles;
  }

  async mine(user: AuthUser): Promise<MyPublicProfileDto> {
    const [p, profile, on] = await Promise.all([
      this.prisma.publicProfile.findUnique({ where: { userId: user.id } }),
      this.prisma.profile.findUnique({ where: { userId: user.id }, select: { fullNameEn: true } }),
      this.featureOn(),
    ]);
    let suggested = '';
    const base = suggestHandle(profile?.fullNameEn);
    if (!p && base) suggested = (await this.prisma.publicProfile.findUnique({ where: { handle: base }, select: { userId: true } })) ? `${base}-${user.id.slice(-4)}`.toLowerCase() : base;
    return {
      saved: Boolean(p),
      enabled: p?.enabled ?? false,
      handle: p?.handle ?? suggested,
      headline: p?.headline ?? '',
      bio: p?.bio ?? '',
      showLinks: p?.showLinks ?? true,
      showCertificates: p?.showCertificates ?? true,
      showBadges: p?.showBadges ?? true,
      showPoints: p?.showPoints ?? true,
      showSkills: p?.showSkills ?? false,
      photo: photoVersion(p),
      suggestedHandle: suggested,
      hiddenByAdmin: Boolean(p?.hiddenAt),
      featureOff: !on,
    };
  }

  async update(user: AuthUser, input: PublicProfileUpdate): Promise<MyPublicProfileDto> {
    if (input.enabled && !(await this.featureOn())) throw new ForbiddenException({ code: 'PUBLIC_PROFILES_OFF', message: 'Public pages are turned off' });
    const data = { ...input };
    try {
      await this.prisma.publicProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException({ code: 'HANDLE_TAKEN', message: 'This name is taken', errors: [{ path: 'handle', message: 'This name is taken' }] });
      throw e;
    }
    return this.mine(user);
  }

  async setPhoto(user: AuthUser, file: Express.Multer.File | undefined): Promise<MyPublicProfileDto> {
    if (!file?.buffer?.length) throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Choose a photo' });
    if (file.buffer.length > PUBLIC_PHOTO_MAX_BYTES) throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'The photo is larger than 2 MB' });
    const type = detectImageType(file.buffer);
    if (!type) throw new BadRequestException({ code: 'FILE_TYPE', message: 'Upload a JPG, PNG or WebP image' });
    const p = await this.prisma.publicProfile.findUnique({ where: { userId: user.id } });
    if (!p) throw new ConflictException({ code: 'PUBLIC_PROFILE_NOT_SAVED', message: 'Save your page first' });
    const key = await this.storage.put('profile-photos', file.buffer, type);
    await this.prisma.publicProfile.update({ where: { userId: user.id }, data: { photoKey: key } });
    await this.safeDelete(p.photoKey);
    return this.mine(user);
  }

  async removePhoto(user: AuthUser): Promise<MyPublicProfileDto> {
    const p = await this.prisma.publicProfile.findUnique({ where: { userId: user.id } });
    if (p?.photoKey) {
      await this.prisma.publicProfile.update({ where: { userId: user.id }, data: { photoKey: null } });
      await this.safeDelete(p.photoKey);
    }
    return this.mine(user);
  }

  /** The owner's own photo (also while the page is off, for the preview). */
  async myPhoto(user: AuthUser): Promise<{ body: Buffer; contentType: string }> {
    const p = await this.prisma.publicProfile.findUnique({ where: { userId: user.id }, select: { photoKey: true } });
    return this.bytes(p?.photoKey);
  }

  /** A page the public may see: on, not taken down, account not deleted, feature on. */
  private async visible(handle: string) {
    const h = handleSchema.safeParse(handle);
    if (!h.success) return null;
    const p = await this.prisma.publicProfile.findUnique({
      where: { handle: h.data },
      include: { user: { select: { id: true, deletedAt: true, createdAt: true, profile: { select: { fullNameEn: true, fullNameAr: true, linkedinUrl: true, githubUrl: true, websiteUrl: true, kaggleUrl: true, huggingfaceUrl: true, productionTools: true, skills: { select: { skill: true, level: true } } } } } } },
    });
    if (!p || !p.enabled || p.hiddenAt || p.user.deletedAt || !(await this.featureOn())) return null;
    return p;
  }

  async publicView(handle: string): Promise<PublicProfileDto> {
    const p = await this.visible(handle);
    if (!p) throw new NotFoundException('Not found');
    const userId = p.userId;
    const pr = p.user.profile;
    const [certs, badges, points] = await Promise.all([
      p.showCertificates
        ? this.prisma.certificate.findMany({ where: { revokedAt: null, enrollment: { userId } }, orderBy: { issuedAt: 'desc' }, select: { serial: true, courseTitleEn: true, courseTitleAr: true, issuedAt: true, grade: true } })
        : null,
      p.showBadges
        ? this.prisma.userBadge.findMany({ where: { userId, badge: { active: true } }, orderBy: { awardedAt: 'desc' }, take: 24, select: { awardedAt: true, badge: { select: { code: true, icon: true, nameEn: true, nameAr: true } } } })
        : null,
      p.showPoints ? this.prisma.pointsEntry.aggregate({ where: { userId, voidedAt: null }, _sum: { points: true } }) : null,
    ]);
    const links: { kind: PublicLinkKind; url: string }[] = [];
    if (p.showLinks && pr) {
      const all: [PublicLinkKind, string | null][] = [
        ['linkedin', pr.linkedinUrl],
        ['github', pr.githubUrl],
        ['website', pr.websiteUrl],
        ['kaggle', pr.kaggleUrl],
        ['huggingface', pr.huggingfaceUrl],
      ];
      for (const [kind, url] of all) if (url && /^https:\/\//i.test(url)) links.push({ kind, url });
    }
    return {
      handle: p.handle,
      name: pr?.fullNameEn || pr?.fullNameAr || p.handle,
      nameAr: pr?.fullNameAr || null,
      headline: p.headline,
      bio: p.bio,
      photo: photoVersion(p),
      links,
      certificates: certs?.map((c) => ({ ...c, issuedAt: c.issuedAt.toISOString() })) ?? null,
      badges: badges?.map((b) => ({ ...b.badge, awardedAt: b.awardedAt.toISOString() })) ?? null,
      points: points ? Math.max(0, points._sum.points ?? 0) : null,
      skills: p.showSkills ? publicSkills(pr?.skills ?? []).map((r) => ({ skill: r.skill, level: r.level })) : null,
      tools: p.showSkills ? (pr?.productionTools ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 20) : null,
      memberSince: p.user.createdAt.toISOString(),
    };
  }

  async publicPhoto(handle: string): Promise<{ body: Buffer; contentType: string }> {
    const p = await this.visible(handle);
    return this.bytes(p?.photoKey);
  }

  // ------------------------------------------------------------------ admin

  async adminList(): Promise<{ userId: string; handle: string; name: string | null; email: string; enabled: boolean; hidden: boolean; updatedAt: string }[]> {
    const rows = await this.prisma.publicProfile.findMany({
      where: { user: { deletedAt: null }, OR: [{ enabled: true }, { hiddenAt: { not: null } }] },
      orderBy: { updatedAt: 'desc' },
      take: 500,
      include: { user: { select: { email: true, profile: { select: { fullNameEn: true, fullNameAr: true } } } } },
    });
    return rows.map((r) => ({
      userId: r.userId,
      handle: r.handle,
      name: r.user.profile?.fullNameEn || r.user.profile?.fullNameAr || null,
      email: r.user.email,
      enabled: r.enabled,
      hidden: Boolean(r.hiddenAt),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  async adminHide(actor: AuthUser, userId: string, hidden: boolean): Promise<void> {
    const p = await this.prisma.publicProfile.findUnique({ where: { userId } });
    if (!p) throw new NotFoundException('No public page');
    await this.prisma.publicProfile.update({ where: { userId }, data: hidden ? { hiddenAt: new Date(), hiddenById: actor.id } : { hiddenAt: null, hiddenById: null } });
    await this.audit.log({ actorId: actor.id, action: hidden ? 'public_profile.hidden' : 'public_profile.shown', entityType: 'User', entityId: userId, metadata: { handle: p.handle } });
  }

  // ------------------------------------------------------------------ helpers

  private async bytes(key: string | null | undefined): Promise<{ body: Buffer; contentType: string }> {
    if (!key) throw new NotFoundException('No photo');
    const body = await this.storage.get(key);
    const contentType = body ? detectImageType(body) : null;
    if (!body || !contentType) throw new NotFoundException('No photo');
    return { body, contentType };
  }

  async safeDelete(key: string | null | undefined): Promise<void> {
    if (!key) return;
    try {
      await this.storage.delete(key);
    } catch (err) {
      this.logger.warn(`Could not delete profile photo ${key}: ${String(err)}`);
    }
  }
}
