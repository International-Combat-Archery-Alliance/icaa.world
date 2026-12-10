import {
  articleSeed,
  expect,
  formatArticleDate,
  test,
} from '../support/articles-fixtures';

/**
 * Articles is the representative NON-event flow: it proves the harness
 * drives a second real service end to end (articles-api + the public
 * `/news/:slug` page), not just the event backend.
 *
 * The article is seeded over HTTP with the stub ADMIN token (create draft ->
 * publish), then the browser verifies what a visitor actually sees. Nothing
 * is seeded through the admin UI here; the UI write path is covered by the
 * admin event specs, and this spec is about the public rendering contract.
 */
test.describe('articles', () => {
  test(
    'published article renders on its public page',
    { tag: '@articles' },
    async ({ page, articlesApi, runId }) => {
      const seed = articleSeed(runId);

      const draft = await articlesApi.createDraft(seed);
      expect(draft.status).toBe('draft');
      expect(draft.publishedAt ?? null).toBeNull();

      const published = await articlesApi.publish(seed.slug);
      expect(published.status).toBe('published');
      expect(published.publishedAt).toBeTruthy();

      await page.goto(`/news/${seed.slug}`);

      await expect(
        page.getByRole('heading', { level: 1, name: seed.title }),
      ).toBeVisible();

      const expectedDate = formatArticleDate(published.publishedAt!);
      await expect(page.getByText(expectedDate, { exact: true })).toBeVisible();

      await expect(
        page.getByText(seed.bodyText, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(`Harness header ${runId}`, { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByText(seed.listItemText, { exact: true }),
      ).toBeVisible();

      await expect(page).toHaveTitle(`${seed.title} - ICAA News`);
    },
  );

  test(
    'published article appears in the home news feed',
    { tag: '@articles' },
    async ({ page, articlesApi, runId }) => {
      const seed = articleSeed(runId);
      await articlesApi.createDraft(seed);
      await articlesApi.publish(seed.slug);

      await page.goto('/');

      // The feed is the public list API (newest first) rendered client-side,
      // so this waits for the article list request to resolve.
      const link = page.locator(`a[href="/news/${seed.slug}"]`);
      await expect(link).toBeVisible();
      await expect(link).toContainText(seed.title);
      await expect(link).toContainText(seed.excerpt);
    },
  );
});
