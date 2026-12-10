import type { APIRequestContext } from '@playwright/test';
import { config } from './config';

/**
 * Minimal typed client for the real local `articles-api` (port 3104).
 *
 * Routes (see articles-api/spec/api.yaml):
 *   GET    /articles/v1                  list published (public)
 *   POST   /articles/v1                  create draft (ADMIN bearer or cookie)
 *   GET    /articles/v1/{slug}           get published article (public, 404 for drafts)
 *   GET    /articles/v1/admin            list all articles (ADMIN)
 *   PATCH  /articles/v1/{slug}           update (ADMIN)
 *   DELETE /articles/v1/{slug}           delete (ADMIN)
 *   POST   /articles/v1/{slug}/publish   draft -> published (ADMIN)
 *   POST   /articles/v1/{slug}/unpublish published -> draft (ADMIN)
 *
 * The auth is the same JWT the frontend uses: a stub-minted ADMIN token is
 * enough, because the API verifies the token signature against the login
 * JWKS endpoint (LOGIN_JWKS_URL is pointed at the stub by the E2E stack).
 *
 * All data names are derived from the per-test `runId`, so repeated local
 * runs against the dedicated `articles-api-e2e` table never collide.
 */

const ARTICLES_BASE_PATH = '/articles/v1';

export interface EditorJsBlock {
  type: string;
  data: Record<string, unknown>;
  tunes?: Record<string, unknown>;
}

export interface EditorJsContent {
  time?: number;
  blocks: EditorJsBlock[];
  version?: string;
}

export interface Article {
  slug: string;
  title: string;
  excerpt: string;
  content: EditorJsContent;
  status: 'draft' | 'published';
  author?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string | null;
  version: number;
}

export interface ArticleList {
  data: Article[];
  cursor?: string;
  hasNextPage: boolean;
}

export interface CreateArticleInput {
  slug: string;
  title: string;
  excerpt: string;
  content: EditorJsContent;
}

export interface ArticleSeed extends CreateArticleInput {
  /** Plain paragraph text, asserted on the rendered article page. */
  bodyText: string;
  /** First bullet of the list block, asserted on the rendered page. */
  listItemText: string;
}

/** URL-friendly slug derived from a Playwright runId. */
export function articleSlug(runId: string): string {
  return `e2e-${runId}-article`;
}

/**
 * Deterministic per-run article payload.
 *
 * The content is real Editor.js JSON: `ArticlePage` renders it through
 * `EditorJsRenderer`, so a `paragraph`, `header`, and `list` block prove the
 * whole content pipeline (API storage -> public page) works.
 */
export function articleSeed(runId: string): ArticleSeed {
  const title = `E2E ${runId} article`;
  const bodyText = `Harness paragraph ${runId}: published Editor.js content renders on the public article page.`;
  const listItemText = `Harness list item ${runId}`;

  return {
    slug: articleSlug(runId),
    title,
    excerpt: `Excerpt for E2E article ${runId}.`,
    bodyText,
    listItemText,
    content: {
      time: Date.now(),
      blocks: [
        {
          type: 'header',
          data: { text: `Harness header ${runId}`, level: 2 },
        },
        { type: 'paragraph', data: { text: bodyText } },
        {
          type: 'list',
          data: {
            style: 'unordered',
            items: [
              { content: listItemText, items: [] },
              { content: `Second item ${runId}`, items: [] },
            ],
          },
        },
      ],
      version: '2.31.0',
    },
  };
}

/** Format a timestamp exactly like `ArticlePage.formatDate` does. */
export function formatArticleDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

const MAX_ERROR_BODY = 500;

async function failureMessage(
  action: string,
  response: {
    status: () => number;
    text: () => Promise<string>;
  },
): Promise<string> {
  const body = await response.text();
  const trimmed =
    body.length > MAX_ERROR_BODY ? `${body.slice(0, MAX_ERROR_BODY)}...` : body;
  return `${action} failed with HTTP ${response.status()}: ${trimmed}`;
}

function authHeaders(token: string | undefined): Record<string, string> {
  return token === undefined ? {} : { Authorization: `Bearer ${token}` };
}

export interface ArticlesClient {
  /** Create a draft. Throws unless the API returns 201. */
  createDraft(input: CreateArticleInput): Promise<Article>;
  /** Publish an existing draft. Throws unless the API returns 200. */
  publish(slug: string): Promise<Article>;
  /** Get a published article; returns null for 404 (draft or missing). */
  getPublished(slug: string): Promise<Article | null>;
  /** List published articles, newest first. */
  listPublished(params?: {
    limit?: number;
    cursor?: string;
  }): Promise<ArticleList>;
  /** True when the client sends an Authorization header. */
  readonly authenticated: boolean;
}

/**
 * Build a client bound to one Playwright `APIRequestContext`.
 *
 * Pass `token: undefined` to make unauthenticated calls (negative tests).
 */
export function createArticlesClient(
  request: APIRequestContext,
  options: { token?: string } = {},
): ArticlesClient {
  const token = options.token;
  const base = config.articlesApiUrl.replace(/\/$/, '');
  const url = (path: string) => `${base}${ARTICLES_BASE_PATH}${path}`;
  const headers = authHeaders(token);

  return {
    authenticated: token !== undefined,

    async createDraft(input) {
      const response = await request.post(url(''), {
        headers,
        data: input,
      });
      if (response.status() !== 201) {
        throw new Error(await failureMessage('Create article', response));
      }
      const body = (await response.json()) as { article: Article };
      return body.article;
    },

    async publish(slug) {
      const response = await request.post(url(`/${slug}/publish`), { headers });
      if (!response.ok()) {
        throw new Error(await failureMessage(`Publish ${slug}`, response));
      }
      const body = (await response.json()) as { article: Article };
      return body.article;
    },

    async getPublished(slug) {
      const response = await request.get(url(`/${slug}`), { headers });
      if (response.status() === 404) return null;
      if (!response.ok()) {
        throw new Error(await failureMessage(`Get article ${slug}`, response));
      }
      const body = (await response.json()) as { article: Article };
      return body.article;
    },

    async listPublished(params = {}) {
      const response = await request.get(url(''), {
        headers,
        params: {
          ...(params.limit === undefined ? {} : { limit: params.limit }),
          ...(params.cursor === undefined ? {} : { cursor: params.cursor }),
        },
      });
      if (!response.ok()) {
        throw new Error(await failureMessage('List articles', response));
      }
      return (await response.json()) as ArticleList;
    },
  };
}

/** Absolute create-article URL, for specs that need a raw status code. */
export function createArticleUrl(): string {
  return `${config.articlesApiUrl.replace(/\/$/, '')}${ARTICLES_BASE_PATH}`;
}

/** Absolute get-article URL, for specs that need a raw status code. */
export function articleUrl(slug: string): string {
  return `${createArticleUrl()}/${slug}`;
}

/** Absolute publish URL, for specs that need a raw status code. */
export function publishArticleUrl(slug: string): string {
  return `${createArticleUrl()}/${slug}/publish`;
}
