import { expect, test } from '@playwright/test';

/** The light sign-up: a few basics, no forced onboarding, and a dismissible "Complete your profile" nudge. */

test('signing up asks only for the basics, lands on the dashboard and nudges (dismissible for the session)', async ({ page, browser }) => {
  const email = `light-${Date.now()}@example.test`;
  await page.goto('/en/register');
  // Name, email, password, the Terms: nothing else (one checkbox, no profile fields).
  await expect(page.locator('main form').getByRole('checkbox')).toHaveCount(1);
  await expect(page.getByLabel('Phone / WhatsApp')).toHaveCount(0);
  await expect(page.getByLabel('LinkedIn')).toHaveCount(0);
  await page.getByLabel('Full name (English)').fill('Light Student');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('Light-Passw0rd-1');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();

  // No onboarding first.
  await page.waitForURL(/\/en\/dashboard$/);
  const nudge = page.getByRole('region', { name: 'Complete your profile' });
  await expect(nudge).toBeVisible();
  await expect(nudge.getByRole('progressbar')).toBeVisible();
  await expect(nudge.getByRole('link', { name: 'Continue my profile' })).toHaveAttribute('href', '/en/onboarding');

  // Dismissed: gone for this session, reloads included.
  await nudge.getByRole('button', { name: 'Hide for now' }).click();
  await expect(nudge).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Complete your profile' })).toHaveCount(0);

  // A new session (same account) shows it again.
  const other = await browser.newContext({ storageState: await page.context().storageState() });
  const again = await other.newPage();
  await again.goto('/en/dashboard');
  await expect(again.getByRole('region', { name: 'Complete your profile' })).toBeVisible();
  await other.close();

  // Onboarding is still there, and every step can be skipped.
  await page.goto('/en/onboarding');
  for (let step = 1; step <= 7; step++) {
    await expect(page.getByText(`Step ${step} of 7`)).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: "You're all set" })).toBeVisible();
});
