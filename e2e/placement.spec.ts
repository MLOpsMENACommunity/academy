import { expect, test } from '@playwright/test';
import { writeXlsx } from '../packages/shared/src/xlsx';
import { ADMIN, JSON_HEADERS } from './support';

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
  const input = page.locator('input[type=file]');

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
