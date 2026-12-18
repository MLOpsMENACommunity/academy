import { expect, request as playwrightRequest, test, type APIRequestContext } from '@playwright/test';
import { ADMIN, apiLogin, BASE, JSON_HEADERS, latestEmail } from './support';

/**
 * "Notify me" on a course that isn't open is an interest form: a signed-out visitor leaves
 * name, email and WhatsApp without creating an account, confirms the email from the inbox,
 * and is on the list. The confirmation email's link also lets them leave.
 */
const stamp = Date.now();
const slug = `e2e-waitlist-${stamp}`;
const title = `E2E Waiting List Course ${stamp}`;
const email = `e2e-waitlist-${stamp}@example.test`;

let admin: APIRequestContext;
let courseId: string;

test.beforeAll(async () => {
  admin = await playwrightRequest.newContext({ baseURL: BASE });
  await apiLogin(admin, ADMIN.email, ADMIN.password);
  const course = await admin.post('/api/admin/courses', {
    headers: JSON_HEADERS,
    data: {
      slug,
      titleEn: title,
      titleAr: `دورة قائمة الانتظار ${stamp}`,
      shortDescriptionEn: 'A coming-soon course created by the waiting-list end-to-end test.',
      shortDescriptionAr: 'دورة قادمة أنشأها اختبار قائمة الانتظار.',
      longDescriptionEn: '',
      longDescriptionAr: '',
      type: 'FREE',
      price: 0,
      currency: 'EGP',
      requiresApproval: true,
      capacity: null,
      status: 'COMING_SOON',
      level: 'INTERMEDIATE',
      language: 'BILINGUAL',
      startDate: null,
      applicationsOpenAt: null,
      applicationDeadline: null,
      durationWeeks: 2,
      hoursPerWeek: 2,
      coverImageUrl: null,
      targetAudience: { en: 'Engineers', ar: 'المهندسون' },
      notFor: { en: '', ar: '' },
      learningOutcomes: { en: ['Hear when it opens'], ar: ['اعرف متى يفتح التسجيل'] },
      prerequisites: { en: [], ar: [] },
      outline: [],
      faq: [],
      included: { liveSessions: true, recordings: true, assignments: false, finalProject: false, certificate: false },
      deliveryPlatform: 'GOOGLE_MEET',
      recordingsPlatform: 'YOUTUBE',
      driveFolderUrl: null,
      youtubePlaylistUrl: null,
      instructorIds: [],
    },
  });
  expect(course.status(), await course.text()).toBe(201);
  courseId = (await course.json()).id;
});

test.afterAll(async () => {
  if (courseId) await admin.post(`/api/admin/courses/${courseId}/archive`, { headers: JSON_HEADERS }).catch(() => undefined);
  await admin.dispose();
});

test('a signed-out visitor fills in the interest form, confirms the email and is on the waiting list', async ({ page }) => {
  // The one-click join is for accounts only: no row, no email.
  const anon = await page.request.post(`/api/courses/${slug}/interest`, { headers: JSON_HEADERS, data: { email } });
  expect(anon.status()).toBe(401);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/en/courses/${slug}`);
  // On phones the CTA is the bar pinned to the bottom: it opens the form on its own page.
  const bar = page.locator('div.sticky.bottom-0');
  await bar.getByRole('link', { name: 'Notify me' }).click();
  await page.waitForURL(new RegExp(`/en/courses/${slug}/notify$`));

  // No account needed: name, email and WhatsApp (an Egyptian mobile typed the local way).
  await page.getByLabel('Your name').fill('Waitlist Visitor');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('WhatsApp number').fill('010 0123 4567');
  await page.getByRole('button', { name: 'Join the waiting list' }).click();
  await expect(page.getByText('Check your email')).toBeVisible();

  // Not confirmed yet: on the list, but not counted as waiting.
  const before = await (await admin.get(`/api/admin/courses/${courseId}/waitlist`)).json();
  expect(before).toMatchObject({ count: 1, waiting: 0 });
  expect(before.entries).toEqual([expect.objectContaining({ email, name: 'Waitlist Visitor', whatsapp: '+201001234567', confirmed: false, student: false })]);

  // Confirm from the inbox: opening the link alone changes nothing, the button confirms.
  const html = await latestEmail(page.request, email);
  const confirm = /https?:\/\/[^\s"<]+\/waitlist\/confirm\?token=[\w%.-]+/.exec(html)?.[0];
  expect(confirm, 'confirm link').toBeTruthy();
  const leave = /https?:\/\/[^\s"<]+\/waitlist\/leave\?token=[\w%.-]+/.exec(html)?.[0];
  expect(leave, 'leave link').toBeTruthy();
  await page.goto(new URL(confirm!).pathname + new URL(confirm!).search);
  expect((await (await admin.get(`/api/admin/courses/${courseId}/waitlist`)).json()).waiting).toBe(0);
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText(/You're on the waiting list for/)).toBeVisible();
  const after = await (await admin.get(`/api/admin/courses/${courseId}/waitlist`)).json();
  expect(after).toMatchObject({ count: 1, waiting: 1 });
  expect(after.entries).toEqual([expect.objectContaining({ email, confirmed: true })]);

  // The leave link works without signing in.
  await page.goto(new URL(leave!).pathname + new URL(leave!).search);
  await page.getByRole('button', { name: 'Leave the list' }).click();
  await expect(page.getByText(/You've left the waiting list/)).toBeVisible();
  expect((await (await admin.get(`/api/admin/courses/${courseId}/waitlist`)).json()).count).toBe(0);
});
