import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { FunnelService } from '../funnel/funnel.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ApplicationsService } from './applications.service';
import type { ApplicationWorkflow } from './workflow.service';

/**
 * The light sign-up: what applying needs depends on the course. These stop at the profile gate
 * or just after it (a closed course answers COURSE_CLOSED once the profile is good enough).
 */
describe('ApplicationsService.apply: profile requirements', () => {
  const findUser = jest.fn();
  const findCourse = jest.fn();
  const prisma = { user: { findUniqueOrThrow: findUser, findUnique: jest.fn() }, course: { findUnique: findCourse } } as unknown as PrismaService;
  const svc = new ApplicationsService(prisma, {} as ApplicationWorkflow, {} as FunnelService);

  const light = { fullNameEn: 'Layla Hassan', preferredLanguage: 'en', acceptedTermsAt: new Date(), secondaryAreas: [], cloudPlatforms: [], productionTools: [], learningGoals: [], interestedTopics: [], preferredTimes: [], skills: [] };
  const paidBasics = { ...light, phone: '+201001234567', country: 'EG', timezone: 'Africa/Cairo' };
  const full = {
    ...paidBasics,
    city: 'Cairo', employmentStatus: 'EMPLOYED_FULL_TIME', jobTitle: 'ML Engineer', experienceYears: 'Y3_5', primaryArea: 'MLOPS',
    googleEmail: 'layla@gmail.com', mlExperienceYears: 'Y1_3', seniority: 'MID', educationLevel: 'BACHELORS',
    linkedinUrl: 'https://www.linkedin.com/in/layla', githubUrl: 'https://github.com/layla', referralSource: 'LINKEDIN',
    communityAnsweredAt: new Date(), telegramUsername: 'layla_ml', discordUsername: 'layla.ml', coreCompletedAt: new Date(),
  };
  // Closed by its deadline: passing the profile gate lands on COURSE_CLOSED, never on a write.
  const course = (type: 'FREE' | 'PAID', recordingsPlatform = 'YOUTUBE', requiresApproval = true) => ({
    id: 'c1', slug: 'c', type, recordingsPlatform, requiresApproval, status: 'OPEN', visibleToEmails: [], applicationsOpenAt: null,
    applicationDeadline: new Date(Date.now() - 86_400_000), screeningQuestions: [], sessions: [],
  });
  const apply = () => svc.apply('u1', { courseSlug: 'c', answers: {} } as never);
  const given = (profile: object | null, c: object) => {
    findUser.mockResolvedValue({ id: 'u1', role: 'STUDENT', emailVerifiedAt: new Date(), profile });
    findCourse.mockResolvedValue(c);
  };
  const refusal = async () => {
    const err = await apply().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    return (err as ForbiddenException).getResponse() as { code: string; missing: string[] };
  };

  it('asks a free course with approval for the basics and 4 screening facts only, and lists what is missing', async () => {
    given(light, course('FREE'));
    const body = await refusal();
    expect(body.code).toBe('PROFILE_INCOMPLETE');
    expect(body.missing).toEqual(['phone', 'country', 'timezone', 'jobTitle', 'experienceYears', 'primaryArea', 'mlExperienceYears']);
    given({ ...paidBasics, jobTitle: 'Data analyst', experienceYears: 'Y1_3', primaryArea: 'MLOPS', mlExperienceYears: 'Y0_1' }, course('FREE'));
    await expect(apply()).rejects.toBeInstanceOf(ConflictException);
    given({ ...full, telegramUsername: null, linkedinUrl: null, githubUrl: null }, course('FREE'));
    await expect(apply()).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets a free course with open enrolment through with the basics only', async () => {
    given(paidBasics, course('FREE', 'YOUTUBE', false));
    await expect(apply()).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets a paid course through with the basics only (no LinkedIn, GitHub, Telegram or Discord)', async () => {
    given(paidBasics, course('PAID'));
    await expect(apply()).rejects.toBeInstanceOf(ConflictException);
    given(light, course('PAID'));
    expect((await refusal()).missing).toEqual(['phone', 'country', 'timezone']);
    given({ ...paidBasics, acceptedTermsAt: null }, course('PAID'));
    expect((await refusal()).missing).toEqual(['acceptedTermsAt']);
  });

  it('asks a paid Google Drive course for the Google account email too', async () => {
    given(paidBasics, course('PAID', 'GOOGLE_DRIVE'));
    expect((await refusal()).missing).toEqual(['googleEmail']);
  });

  it('keeps students who completed their profile before the light sign-up able to apply to both', async () => {
    for (const c of [course('FREE'), course('PAID'), course('PAID', 'GOOGLE_DRIVE')]) {
      given(full, c);
      await expect(apply()).rejects.toBeInstanceOf(ConflictException);
    }
  });

  it('still requires a confirmed email first', async () => {
    findUser.mockResolvedValue({ id: 'u1', role: 'STUDENT', emailVerifiedAt: null, profile: full });
    findCourse.mockResolvedValue(course('PAID'));
    expect(((await apply().catch((e: ForbiddenException) => e)) as ForbiddenException).getResponse()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
  });
});
