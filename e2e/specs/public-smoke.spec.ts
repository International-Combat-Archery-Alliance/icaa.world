import { expect, test } from '../support/fixtures';

/**
 * Tiny public-site smoke coverage. Tagged `@public` so it is easy to target:
 *   bunx playwright test --project=chromium --grep @public
 *
 * No fixed sleeps; no dependency on specific event data.
 */
test.describe('@public public smoke', () => {
  test('home page renders its hero and primary navigation', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'International Combat Archery Alliance',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Events', exact: true }).first(),
    ).toBeVisible();
  });

  test('primary navigation to the about page works', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('link', { name: 'Who are the ICAA', exact: true })
      .first()
      .click();

    await expect(page).toHaveURL(/\/about-icaa$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'About The ICAA' }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Our Mission' }),
    ).toBeVisible();
  });

  test('events list page loads its structure', async ({ page }) => {
    await page.goto('/events');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Events', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(/No events found!|Current Events|Past Events/),
    ).toBeVisible();
    await expect(page.getByText('Error Loading Events')).toHaveCount(0);
  });
});
