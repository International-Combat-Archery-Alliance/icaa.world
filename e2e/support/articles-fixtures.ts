import { createArticlesClient, type ArticlesClient } from './articles-client';
import { test as base } from './fixtures';

/**
 * Article specs extend the shared base fixtures with an `articlesApi`
 * fixture bound to the stub-minted ADMIN token. Everything else
 * (`runId`, `adminToken`, `adminPage`, `apiContext`, `page`) comes from
 * `./fixtures`.
 *
 * Usage:
 *
 *   import { test, expect } from '../support/articles-fixtures';
 *
 *   test('...', { tag: '@articles' }, async ({ page, articlesApi, runId }) => {
 *     const seed = articleSeed(runId);
 *     await articlesApi.createDraft(seed);
 *   });
 */
export const test = base.extend<{ articlesApi: ArticlesClient }>({
  articlesApi: async ({ request, adminToken }, use) => {
    await use(createArticlesClient(request, { token: adminToken }));
  },
});

export { expect } from './fixtures';
export {
  articleSeed,
  articleSlug,
  articleUrl,
  createArticleUrl,
  formatArticleDate,
  publishArticleUrl,
} from './articles-client';
export type {
  Article,
  ArticlesClient,
  ArticleSeed,
  CreateArticleInput,
} from './articles-client';
