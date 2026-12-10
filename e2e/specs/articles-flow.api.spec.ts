import {
  articleSeed,
  articleUrl,
  createArticleUrl,
  expect,
  test,
} from '../support/articles-fixtures';
import { config } from '../support/config';

/**
 * Contract checks for the real local articles API. These are cheap (no
 * browser) and pin the behaviour the browser spec depends on:
 *
 *   - admin authorization is enforced on writes,
 *   - drafts are invisible to the public read route,
 *   - publishing flips status and sets publishedAt,
 *   - the public list contains the published article,
 *   - slugs are unique (409), matching the real DynamoDB partition key.
 *
 * The API project (`--project=api`) runs only `*.api.spec.ts` files.
 */
test.describe('articles API contract', () => {
  test(
    'unauthenticated create is rejected',
    { tag: '@articles' },
    async ({ request, runId }) => {
      const response = await request.post(createArticleUrl(), {
        data: articleSeed(runId),
      });

      expect(response.status()).toBe(401);
      const body = (await response.json()) as { code: string };
      expect(body.code).toBe('AuthError');
    },
  );

  test(
    'non-admin token cannot create an article',
    { tag: '@articles' },
    async ({ request, runId }) => {
      test.skip(
        config.authMode !== 'stub',
        'needs the stub /test-token endpoint to mint a non-admin token',
      );

      const minted = await request.get(`${config.authStubUrl}/test-token`, {
        params: { roles: '' },
      });
      expect(minted.ok()).toBe(true);
      const { token } = (await minted.json()) as { token: string };

      const response = await request.post(createArticleUrl(), {
        headers: { Authorization: `Bearer ${token}` },
        data: articleSeed(runId),
      });

      // The API's OpenAPI validator maps scope failures to 401 AuthError.
      expect(response.status()).toBe(401);
      const body = (await response.json()) as { code: string };
      expect(body.code).toBe('AuthError');
    },
  );

  test(
    'draft is private, publish makes it publicly readable',
    { tag: '@articles' },
    async ({ request, articlesApi, runId }) => {
      const seed = articleSeed(runId);

      const draft = await articlesApi.createDraft(seed);
      expect(draft.status).toBe('draft');
      expect(draft.author).toBeTruthy();

      const draftRead = await request.get(articleUrl(seed.slug));
      expect(draftRead.status()).toBe(404);

      const published = await articlesApi.publish(seed.slug);
      expect(published.status).toBe('published');
      expect(published.publishedAt).toBeTruthy();
      expect(published.version).toBeGreaterThan(draft.version);

      const publicRead = await request.get(articleUrl(seed.slug));
      expect(publicRead.status()).toBe(200);
      const body = (await publicRead.json()) as {
        article: { slug: string; status: string; publishedAt: string };
      };
      expect(body.article.slug).toBe(seed.slug);
      expect(body.article.status).toBe('published');
      expect(body.article.publishedAt).toBe(published.publishedAt);

      const list = await articlesApi.listPublished({ limit: 50 });
      expect(list.data.map((article) => article.slug)).toContain(seed.slug);
    },
  );

  test(
    'duplicate slug is rejected with 409',
    { tag: '@articles' },
    async ({ request, articlesApi, adminToken, runId }) => {
      const seed = articleSeed(runId);
      await articlesApi.createDraft(seed);

      const duplicate = await request.post(createArticleUrl(), {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: seed,
      });

      expect(duplicate.status()).toBe(409);
      const body = (await duplicate.json()) as { code: string };
      expect(body.code).toBe('AlreadyExists');
    },
  );
});
