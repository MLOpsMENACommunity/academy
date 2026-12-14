import { expect, test } from '@playwright/test';
import { writeXlsx } from '../packages/shared/src/xlsx';
import { ADMIN, JSON_HEADERS, registerAccount } from './support';

/** Placement test bank: an admin uploads questions from Excel and sees them per domain and level. */
const stamp = Date.now();
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

test('admins upload placement questions and see the coverage', async ({ browser }) => {
  const ctx = await browser.newContext();
  await ctx.request.post('/api/auth/login', {
    headers: JSON_HEADERS,
    data: { email: ADMIN.email, password: ADMIN.password },
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/en/admin/placement');
  await expect(page.getByRole('heading', { name: 'Placement test questions' })).toBeVisible();
  // The coverage table has loaded (the page is interactive).
  await expect(page.getByRole('button', { name: 'Kubernetes' })).toBeVisible();
  const input = page.locator('input[type=file][accept^=".xlsx"]');

  // A bad row is listed with its row number.
  const header = [
    'domain',
    'level',
    'subtopic',
    'type',
    'question',
    'option1',
    'option2',
    'correct',
    'explanation',
  ];
  await input.setInputFiles({
    name: 'bad.xlsx',
    mimeType: XLSX,
    buffer: Buffer.from(
      writeXlsx([header, ['COOKING', '1', '', 'single', 'Q?', 'a', 'b', '1', '']]),
    ),
  });
  await expect(page.getByText('Row 2: Unknown domain “COOKING”')).toBeVisible();

  // One question per level in Kubernetes.
  const rows = [
    header,
    ...[1, 2, 3, 4].map((l) => [
      'KUBERNETES',
      String(l),
      'Pods and deployments',
      'single',
      `E2E ${stamp} level ${l}?`,
      'right',
      'wrong',
      '1',
      'Because.',
    ]),
  ];
  await input.setInputFiles({
    name: 'bank.xlsx',
    mimeType: XLSX,
    buffer: Buffer.from(writeXlsx(rows)),
  });
  await expect(page.getByText('4 questions ready')).toBeVisible();
  await page.getByRole('button', { name: 'Save to the bank' }).click();
  await expect(page.getByText('4 questions added, 0 removed.')).toBeVisible();

  await page.getByLabel('Domain').selectOption('KUBERNETES');
  await expect(page.getByText(`E2E ${stamp} level 3?`)).toBeVisible();

  // Clean up: these questions were only for this test.
  const list = (await (
    await ctx.request.get('/api/admin/placement/questions?domain=KUBERNETES')
  ).json()) as { id: string; promptEn: string }[];
  for (const q of list.filter((x) => x.promptEn.startsWith(`E2E ${stamp}`))) {
    expect(
      (
        await ctx.request.delete(`/api/admin/placement/questions/${q.id}`, {
          headers: { Origin: JSON_HEADERS.Origin },
        })
      ).status(),
    ).toBe(204);
  }
  expect(errors).toEqual([]);
  await ctx.close();
});

test('a student takes the adaptive test and sees their level and feedback', async ({ browser }) => {
  // Five Kubernetes questions per level (the minimum to open a domain); "right" is always correct.
  const admin = await browser.newContext();
  await admin.request.post('/api/auth/login', { headers: JSON_HEADERS, data: { email: ADMIN.email, password: ADMIN.password } });
  const questions = [1, 2, 3, 4].flatMap((level) =>
    [0, 1, 2, 3, 4].map((i) => ({
      domain: 'KUBERNETES',
      level,
      active: true,
      question: {
        kind: 'SINGLE',
        promptEn: `E2E ${stamp} K8s L${level} #${i}?`,
        promptAr: '',
        weight: 1,
        explanationEn: 'Because.',
        explanationAr: '',
        topic: i % 2 ? 'Pods and deployments' : 'Networking',
        options: [
          { labelEn: 'right', labelAr: '', correct: true },
          { labelEn: 'wrong', labelAr: '', correct: false },
        ],
      },
    })),
  );
  const imported = await admin.request.post('/api/admin/placement/import', { headers: JSON_HEADERS, data: { mode: 'ADD', questions } });
  expect(imported.status(), await imported.text()).toBe(200);

  const ctx = await browser.newContext();
  await registerAccount(ctx.request, { email: `e2e-placement-${stamp}@example.test`, password: 'e2e-student-password' });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/en/placement');
  await expect(page.getByRole('heading', { name: 'How it works' })).toBeVisible();
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Kubernetes' }) });
  await card.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Question 1 of 12')).toBeVisible();

  // Copying a question is refused and noted.
  await page.locator('#placement-q').dispatchEvent('copy');
  await expect(page.getByText('Questions can’t be copied')).toBeVisible();

  // An answer needs a confidence too.
  await page.getByRole('radio', { name: 'right' }).check();
  await page.getByRole('button', { name: 'Next question' }).click();
  await expect(page.getByText('Say how sure you are first.')).toBeVisible();

  for (let n = 1; n <= 12; n++) {
    await expect(page.getByText(`Question ${n} of 12`)).toBeVisible();
    // Wrong (but sure) on question 2: a misconception.
    await page.getByRole('radio', { name: n === 2 ? 'wrong' : 'right' }).check();
    await page.getByRole('radio', { name: 'I’m sure' }).check();
    await page.getByRole('button', { name: n === 12 ? 'Finish the test' : 'Next question' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Your result in Kubernetes' })).toBeVisible();
  await expect(page.getByText('92% right in 12 questions')).toBeVisible();
  await expect(page.getByText('Sure but wrong (misconceptions)')).toBeVisible();
  await expect(page.getByText('Misconception', { exact: true })).toBeVisible();
  await expect(page.getByText('tried to copy 1 time')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Review your answers' })).toBeVisible();

  // The personal roadmap: what to fix first (the misconception), the next phases, free resources.
  await page.getByRole('link', { name: 'See my roadmap' }).click();
  await expect(page.getByRole('heading', { name: 'My roadmap' })).toBeVisible();
  const plan = page.getByRole('region', { name: 'Kubernetes' });
  await expect(plan.getByRole('heading', { name: '1. Fix first' })).toBeVisible();
  await expect(plan.getByText('Misconception', { exact: true })).toBeVisible();
  await expect(plan.getByRole('link', { name: /Specialization/ }).first()).toHaveAttribute('href', /\/en\/roadmaps\/senior-mlops-engineer#/);
  await expect(plan.getByRole('heading', { name: 'Academy courses for your level' })).toBeVisible();
  await page.goBack();

  // Back on the list: the level, and no Start until the retake date.
  await page.getByRole('link', { name: 'All topics' }).click();
  await expect(card.getByRole('link', { name: 'See result' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Start' })).toHaveCount(0);
  await expect(card.getByText('You can retake it on')).toBeVisible();

  // Clean up the questions (the throwaway student keeps its attempt).
  const list = (await (await admin.request.get('/api/admin/placement/questions?domain=KUBERNETES')).json()) as { id: string; promptEn: string }[];
  for (const q of list.filter((x) => x.promptEn.startsWith(`E2E ${stamp}`))) {
    expect((await admin.request.delete(`/api/admin/placement/questions/${q.id}`, { headers: { Origin: JSON_HEADERS.Origin } })).status()).toBe(204);
  }
  expect(errors).toEqual([]);
  await admin.close();
  await ctx.close();
});
