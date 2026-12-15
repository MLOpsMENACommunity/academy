import { describe, expect, it } from 'vitest';
import { registerFormSchema, registerSchema } from './auth';
import {
  adminSectionSchemaFor,
  FREE_COURSE_FIELDS,
  missingForApplication,
  PAID_COURSE_FIELDS,
  requiredFieldsFor,
  sectionSchemaFor,
  type ProfileDto,
} from './profile';

/** What a light sign-up leaves on the profile: the name, the language and the accepted Terms. */
const light: Partial<ProfileDto> = { fullNameEn: 'Layla Hassan', preferredLanguage: 'en', acceptedTermsAt: '2026-12-09T10:00:00.000Z' };

const paidBasics: Partial<ProfileDto> = { ...light, phone: '+201001234567', country: 'EG', timezone: 'Africa/Cairo' };

const full: Partial<ProfileDto> = {
  ...paidBasics,
  city: 'Cairo',
  employmentStatus: 'EMPLOYED_FULL_TIME',
  jobTitle: 'ML Engineer',
  experienceYears: 'Y3_5',
  primaryArea: 'MLOPS',
  googleEmail: 'layla@gmail.com',
  mlExperienceYears: 'Y1_3',
  seniority: 'MID',
  educationLevel: 'BACHELORS',
  linkedinUrl: 'https://www.linkedin.com/in/layla',
  githubUrl: 'https://github.com/layla',
  referralSource: 'LINKEDIN',
  communityAnsweredAt: '2026-12-09T10:00:00.000Z',
  telegramUsername: 'layla_ml',
  discordUsername: 'layla.ml',
};

const FREE = { type: 'FREE', requiresApproval: true };
const FREE_OPEN = { type: 'FREE', requiresApproval: false };
const PAID = { type: 'PAID', recordingsPlatform: 'YOUTUBE' };
const PAID_DRIVE = { type: 'PAID', recordingsPlatform: 'GOOGLE_DRIVE' };

describe('sign-up asks only for the basics', () => {
  it('the form needs a name, email, password and the Terms', () => {
    const ok = { fullName: 'Layla Hassan', email: 'Layla@Example.com', password: 'long-enough-pw', acceptTerms: true };
    expect(registerFormSchema.parse(ok)).toMatchObject({ fullName: 'Layla Hassan', email: 'layla@example.com', role: 'STUDENT' });
    expect(registerFormSchema.safeParse({ ...ok, fullName: ' ' }).success).toBe(false);
    expect(registerFormSchema.safeParse({ ...ok, acceptTerms: false }).success).toBe(false);
    expect(registerFormSchema.safeParse({ ...ok, password: 'short' }).success).toBe(false);
    expect(registerFormSchema.safeParse({ ...ok, role: 'ADMIN' }).success).toBe(false);
  });

  it('the API still accepts older clients that send no name (the profile nudge asks later)', () => {
    expect(registerSchema.safeParse({ email: 'a@b.co', password: 'long-enough-pw' }).success).toBe(true);
    expect(registerSchema.safeParse({ email: 'a@b.co', password: 'long-enough-pw', fullName: 'x' }).success).toBe(false);
  });
});

describe('every profile step saves with gaps', () => {
  it('saves empty required fields as null, and still checks what is filled in', () => {
    expect(sectionSchemaFor('core', null).parse({ fullNameEn: '', phone: '', country: null })).toMatchObject({ fullNameEn: null, phone: null, country: null });
    expect(sectionSchemaFor('core', null).parse({ phone: '01001234567', country: 'EG' }).phone).toBe('+201001234567');
    expect(sectionSchemaFor('core', null).safeParse({ phone: '12' }).success).toBe(false);
    expect(sectionSchemaFor('links', null).parse({ linkedinUrl: '', githubUrl: '' })).toEqual({ linkedinUrl: null, githubUrl: null });
    expect(sectionSchemaFor('links', null).safeParse({ linkedinUrl: 'https://github.com/x' }).success).toBe(false);
    expect(sectionSchemaFor('community', null).parse({})).toMatchObject({ referralSource: null, communityMember: null, marketingEmails: false, telegramUsername: null });
    expect(sectionSchemaFor('community', null).safeParse({ telegramUsername: 'ab' }).success).toBe(false);
    expect(sectionSchemaFor('professional', null).parse({}).seniority).toBeNull();
    expect(sectionSchemaFor('education', null).parse({ educationLevel: '' }).educationLevel).toBeNull();
  });

  it('an admin can save a light profile too, but never accepts the Terms for the student', () => {
    const r = adminSectionSchemaFor('core', null).parse({ fullNameEn: 'Layla Hassan', acceptTerms: true });
    expect(r).toMatchObject({ fullNameEn: 'Layla Hassan', phone: null });
    expect(r).not.toHaveProperty('acceptTerms');
  });
});

describe('what applying needs: free vs paid courses', () => {
  it('a free course with approval needs the basics plus 4 screening facts, never LinkedIn, GitHub, Telegram, Discord or education', () => {
    expect(requiredFieldsFor(FREE)).toBe(FREE_COURSE_FIELDS);
    const missing = missingForApplication(light, FREE).map((m) => m.field);
    expect(missing).toEqual(['phone', 'country', 'timezone', 'jobTitle', 'experienceYears', 'primaryArea', 'mlExperienceYears']);
    for (const later of ['linkedinUrl', 'githubUrl', 'telegramUsername', 'discordUsername', 'educationLevel', 'city', 'seniority']) {
      expect(missing).not.toContain(later);
    }
    const screened: Partial<ProfileDto> = { ...paidBasics, jobTitle: 'Data analyst', experienceYears: 'Y1_3', primaryArea: 'MLOPS', mlExperienceYears: 'Y0_1' };
    expect(missingForApplication(screened, FREE)).toEqual([]);
    expect(missingForApplication({ ...screened, jobTitle: null }, FREE)).toEqual([{ field: 'jobTitle', section: 'core' }]);
    expect(missingForApplication(full, FREE)).toEqual([]);
  });

  it('a free course with open enrolment needs only the basics', () => {
    expect(requiredFieldsFor(FREE_OPEN)).toBe(PAID_COURSE_FIELDS);
    expect(missingForApplication(paidBasics, FREE_OPEN)).toEqual([]);
  });

  it('a free course without the approval flag is treated as needing approval', () => {
    expect(requiredFieldsFor({ type: 'FREE' })).toBe(FREE_COURSE_FIELDS);
  });

  it('a paid course needs only the basics: no LinkedIn, GitHub, Telegram or Discord', () => {
    expect(requiredFieldsFor(PAID)).toBe(PAID_COURSE_FIELDS);
    expect(missingForApplication(light, PAID).map((m) => m.field)).toEqual(['phone', 'country', 'timezone']);
    expect(missingForApplication(paidBasics, PAID)).toEqual([]);
    expect(missingForApplication({ ...paidBasics, acceptedTermsAt: null }, PAID)).toEqual([{ field: 'acceptedTermsAt', section: 'core' }]);
  });

  it('a paid course with recordings on Google Drive also needs the Google account email', () => {
    expect(missingForApplication(paidBasics, PAID_DRIVE)).toEqual([{ field: 'googleEmail', section: 'core' }]);
    expect(missingForApplication({ ...paidBasics, googleEmail: 'layla@gmail.com' }, PAID_DRIVE)).toEqual([]);
  });

  it('a student who completed the profile before the light sign-up is ready for both', () => {
    for (const course of [FREE, FREE_OPEN, PAID, PAID_DRIVE]) expect(missingForApplication(full, course)).toEqual([]);
  });

  it('an empty profile misses everything (no crash on null)', () => {
    expect(missingForApplication(null, PAID).map((m) => m.field)).toEqual([...PAID_COURSE_FIELDS]);
  });
});
