import { expect, request as playwrightRequest, test, type APIRequestContext } from '@playwright/test';
import { ADMIN, apiLogin, BASE, JSON_HEADERS, latestEmail, PNG, uiLogin } from './support';

/**
 * The flow the academy exists for: a visitor finds a paid course, registers,
 * completes the required profile, applies, gets shortlisted and accepted,
 * pays, an admin approves the payment, and the student sees the live link.
 */
const stamp = Date.now();
const slug = `e2e-paid-${stamp}`;
const student = { email: `e2e-${stamp}@example.test`, password: 'e2e-student-password', name: `E2E Student ${stamp}` };
const QUESTION = 'What do you want to get out of this course?';
const DOMAIN = 'Which domain would you like to design your capstone for?';

let admin: APIRequestContext;
let courseId: string;
let previousSettings: Record<string, unknown>;

test.beforeAll(async () => {
  admin = await playwrightRequest.newContext({ baseURL: BASE });
  await apiLogin(admin, ADMIN.email, ADMIN.password);

  // Payments are blocked while settings hold placeholders.
  previousSettings = await (await admin.get('/api/admin/settings')).json();
  const s = await admin.put('/api/admin/settings', {
    headers: JSON_HEADERS,
    data: { instapayHandle: 'e2e@instapay', instapayName: 'E2E Academy', vodafoneCashNumber: '01000000000', vodafoneCashName: 'E2E Academy' },
  });
  expect(s.ok()).toBeTruthy();

  const course = await admin.post('/api/admin/courses', {
    headers: JSON_HEADERS,
    data: {
      slug,
      titleEn: `E2E Paid Course ${stamp}`,
      titleAr: `دورة مدفوعة ${stamp}`,
      shortDescriptionEn: 'A paid course created by the end-to-end test.',
      shortDescriptionAr: 'دورة مدفوعة أنشأها اختبار شامل.',
      longDescriptionEn: '',
      longDescriptionAr: '',
      type: 'PAID',
      price: 1500,
      currency: 'EGP',
      requiresApproval: true,
      capacity: 20,
      status: 'OPEN',
      level: 'INTERMEDIATE',
      language: 'BILINGUAL',
      startDate: new Date(Date.now() + 20 * 60_000).toISOString(),
      applicationsOpenAt: null,
      applicationDeadline: null,
      durationWeeks: 4,
      hoursPerWeek: 3,
      coverImageUrl: null,
      targetAudience: { en: 'Engineers', ar: 'المهندسون' },
      notFor: { en: '', ar: '' },
      learningOutcomes: { en: ['Ship models'], ar: ['نشر النماذج'] },
      prerequisites: { en: [], ar: [] },
      outline: [],
      faq: [],
      included: { liveSessions: true, recordings: true, assignments: false, finalProject: false, certificate: false },
      deliveryPlatform: 'GOOGLE_MEET',
      recordingsPlatform: 'GOOGLE_DRIVE',
      driveFolderUrl: 'https://drive.google.com/drive/folders/e2e',
      youtubePlaylistUrl: null,
      instructorIds: [],
    },
  });
  expect(course.status(), await course.text()).toBe(201);
  courseId = (await course.json()).id;

  await admin.put(`/api/admin/courses/${courseId}/questions`, {
    headers: JSON_HEADERS,
    data: {
      questions: [
        { type: 'SHORT_TEXT', labelEn: QUESTION, labelAr: 'ماذا تريد أن تتعلم؟', required: true },
        {
          type: 'SINGLE_SELECT',
          labelEn: DOMAIN,
          labelAr: 'في أي مجال تود تصميم مشروعك الختامي؟',
          required: true,
          options: [
            { value: 'telecom', labelEn: 'Telecom', labelAr: 'الاتصالات' },
            { value: 'own', labelEn: 'My own domain (to be approved)', labelAr: 'مجال خاص بي (يتطلب الموافقة)', requiresDetail: true },
          ],
        },
      ],
    },
  });
  // Starts in 20 minutes: inside the live-link reveal window (60 by default).
  const session = await admin.post(`/api/admin/courses/${courseId}/sessions`, {
    headers: JSON_HEADERS,
    data: {
      titleEn: 'Kickoff',
      titleAr: 'البداية',
      startsAt: new Date(Date.now() + 20 * 60_000).toISOString(),
      durationMin: 90,
      liveUrl: 'https://meet.google.com/e2e-test-link',
      materials: [],
    },
  });
  expect(session.status()).toBe(201);
});

test.afterAll(async () => {
  if (previousSettings) {
    const restored = await admin.put('/api/admin/settings', { headers: JSON_HEADERS, data: previousSettings });
    expect(restored.ok(), 'restore payment settings').toBeTruthy();
  }
  // Keep the catalog clean for the next run.
  if (courseId) await admin.put(`/api/admin/courses/${courseId}`, { headers: JSON_HEADERS, data: { ...(await (await admin.get(`/api/admin/courses/${courseId}`)).json()), status: 'ARCHIVED' } }).catch(() => undefined);
  await admin.dispose();
});

test('visitor → register → profile → apply → shortlist → pay → approve → session link', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 1. Visitor finds the course and clicks apply: sent to log in, then registers.
  await page.goto(`/en/courses/${slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`E2E Paid Course ${stamp}`);
  await page.getByRole('link', { name: 'Apply now' }).first().click();
  await page.waitForURL(/\/en\/login\?returnTo=/);
  await page.locator('main').getByRole('link', { name: 'Sign up' }).click();
  await page.waitForURL(/\/en\/register/);
  // The light sign-up: name, email, password and the Terms only.
  await page.getByLabel('Full name (English)').fill(student.name);
  await page.getByLabel('Email').fill(student.email);
  await page.getByLabel('Password').fill(student.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('You must accept this to continue.')).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();

  // 2. No onboarding first: straight back to the Apply page, which asks to confirm the email.
  await page.waitForURL(new RegExp(`/en/courses/${slug}/apply`));
  await expect(page.getByText(/Confirm your email address before applying/)).toBeVisible();

  // Onboarding stays available, step by step, and every step can be skipped. A field that is
  // filled in is still checked.
  await page.goto('/en/onboarding');
  await expect(page.getByText('Step 1 of 7')).toBeVisible();
  await expect(page.getByLabel('Full name (English)')).toHaveValue(student.name);
  await page.getByLabel('Phone / WhatsApp').fill('12');
  await page.getByLabel('Country of residence').selectOption('EG');
  // Preselected from the account's language (QA M3).
  await expect(page.getByLabel('English', { exact: true })).toBeChecked();
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByLabel('Phone / WhatsApp')).toHaveAttribute('aria-invalid', 'true');
  // Left empty instead: saved without it (the Apply page asks for it below).
  await page.getByLabel('Phone / WhatsApp').fill('');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByText('Step 2 of 7')).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('Step 3 of 7')).toBeVisible();
  // Only the highest degree is asked.
  await expect(page.getByLabel('Field of study')).toHaveCount(0);
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('Step 4 of 7')).toBeVisible();
  // LinkedIn and GitHub only: no other links and no CV upload. A wrong site is refused.
  await expect(page.locator('main form').getByRole('textbox')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Upload CV' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'LinkedIn', exact: true }).fill('https://github.com/e2e-student');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByRole('textbox', { name: 'LinkedIn', exact: true })).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('Step 5 of 7')).toBeVisible();
  // The two hiring questions are no longer asked; a malformed Telegram username is refused.
  await expect(page.getByText(/open to job opportunities/i)).toHaveCount(0);
  await expect(page.getByText(/hiring partners/i)).toHaveCount(0);
  await expect(page.locator('main form').getByRole('radiogroup')).toHaveCount(2);
  await page.getByLabel('Telegram username').fill('ab');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await expect(page.getByLabel('Telegram username')).toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('Step 6 of 7')).toBeVisible();
  // Skills (and Goals) are optional, and say so.
  await expect(page.getByRole('heading', { level: 2, name: 'Skills (optional)' })).toBeVisible();

  // 3. Confirm the email from the inbox.
  const html = await latestEmail(page.request, student.email);
  const link = html.match(/href="([^"]*\/verify-email\?token=[^"]+)"/)?.[1];
  expect(link, 'verification link').toBeTruthy();
  await page.goto(link!.replace(/&amp;/g, '&'));
  await expect(page.getByText('Your email is confirmed.')).toBeVisible();

  // 4. Apply. A paid course needs only the basics: here the phone, plus the Google account email
  // because its recordings are on Google Drive (no LinkedIn, GitHub, Telegram or Discord), with a
  // link to fill them in and come back.
  await page.goto(`/en/courses/${slug}/apply`);
  await expect(page.getByText('Before you apply, add these to your profile')).toBeVisible();
  const missing = page.getByRole('main').getByRole('listitem');
  // Items sit in a list per profile step (itself a list item): match the item's own text.
  await expect(missing.filter({ hasText: /^Phone \/ WhatsApp$/ })).toHaveCount(1);
  await expect(missing.filter({ hasText: /^Google account email/ })).toHaveCount(1);
  await expect(missing.filter({ hasText: /LinkedIn|GitHub|Telegram|Discord/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Fill in Basics' }).click();
  await page.waitForURL(/\/en\/profile\?tab=core&returnTo=/);
  // A local Egyptian number is accepted and stored as +20… (QA L11).
  await page.getByLabel('Phone / WhatsApp').fill('01001234567');
  await page.getByLabel('Google account email').fill(`e2e.${stamp}@gmail.com`);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('✓ Saved')).toBeVisible();
  await page.getByRole('link', { name: 'Continue' }).click();
  await page.waitForURL(new RegExp(`/en/courses/${slug}/apply`));
  await page.getByLabel(QUESTION).fill('Run models in production with confidence.');
  // An unanswered radio question is flagged and gets focus (QA M3).
  await page.getByRole('button', { name: 'Submit application' }).click();
  const domain = page.getByRole('radiogroup', { name: DOMAIN });
  await expect(domain).toHaveAttribute('aria-invalid', 'true');
  await expect(domain.getByLabel('Telecom')).toBeFocused();
  // "My own domain" asks for a description, which is required (QA L24).
  await domain.getByLabel('My own domain (to be approved)').check();
  await page.getByRole('button', { name: 'Submit application' }).click();
  const describe = page.getByRole('textbox', { name: /Describe your choice/ });
  await expect(describe).toBeFocused();
  await expect(describe).toHaveAttribute('aria-invalid', 'true');
  await describe.fill('Healthcare triage');
  await page.getByRole('button', { name: 'Submit application' }).click();
  await page.waitForURL(/\/en\/dashboard\/applications\//);
  const applicationId = page.url().split('/').pop()!.split('?')[0]!;
  await expect(page.getByText('My own domain (to be approved): Healthcare triage')).toBeVisible();
  // The cached course page swaps "Apply" for the student's application (QA V3).
  await page.goto(`/en/courses/${slug}`);
  await expect(page.getByRole('link', { name: 'View my application' }).first()).toBeVisible();

  // 5. Admin shortlists, then accepts (paid course → awaiting payment).
  for (const event of ['SHORTLIST', 'ACCEPT']) {
    const r = await admin.post(`/api/admin/applications/${applicationId}/transition`, { headers: JSON_HEADERS, data: { event } });
    expect(r.ok(), `${event}: ${await r.text()}`).toBeTruthy();
  }
  expect((await (await admin.get(`/api/admin/applications/${applicationId}`)).json()).status).toBe('AWAITING_PAYMENT');

  // 6. Student pays and uploads proof.
  await page.goto('/en/dashboard');
  await page.getByRole('link', { name: 'Pay and upload proof' }).first().click();
  await page.getByLabel('Transaction reference number').fill(`E2E ${stamp}`);
  await page.getByLabel('Sender name').fill(student.name);
  await page.getByLabel('Sender phone or InstaPay address').fill('e2e@instapay');
  await page.locator('#payment-file').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Submit proof' }).click();
  await expect(page.getByText("Thanks! We're verifying your payment")).toBeVisible();

  // 7. Admin approves in the review UI.
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await uiLogin(adminPage, ADMIN.email, ADMIN.password);
  // Straight to this payment: on a shared database the queue may hold older ones too.
  const detail = await (await admin.get(`/api/admin/applications/${applicationId}`)).json();
  const paymentId = detail.payments[0].id as string;
  await adminPage.goto(`/en/admin/payments/${paymentId}`);
  await expect(adminPage.getByText(student.name).first()).toBeVisible();
  await adminPage.getByLabel('I verified this reference and amount in the transaction history').check();
  await adminPage.getByRole('button', { name: 'Approve and enrol' }).click();
  await expect(adminPage.getByText('Approved', { exact: true }).first()).toBeVisible();
  await adminContext.close();

  // 8. Student is enrolled and sees the live session link.
  await page.goto(`/en/learn/${slug}`);
  const join = page.getByRole('link', { name: /Join live session/ });
  await expect(join).toBeVisible();
  await expect(join).toHaveAttribute('href', 'https://meet.google.com/e2e-test-link');

  expect(errors).toEqual([]);
});
