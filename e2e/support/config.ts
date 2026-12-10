import path from 'node:path';

/**
 * Typed E2E configuration.
 *
 * Every default is local-only. No production hostnames belong in this file or
 * in `.env.e2e`; overrides come from `process.env` when a developer needs a
 * different port or backend checkout.
 *
 * This module is imported by `playwright.config.ts`, the stack lifecycle
 * scripts, the auth stub, and the shared fixtures. Keep it dependency-free
 * (node:path only) so it can run under Playwright, Bun, and plain Node.
 */

const repoRoot = path.resolve(import.meta.dirname, '..', '..');

function envFlag(name: string, defaultValue: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === '') return defaultValue;
  return !['0', 'false', 'no', 'off'].includes(value.toLowerCase());
}

function envString(name: string, defaultValue: string): string {
  const value = process.env[name];
  return value === undefined || value === '' ? defaultValue : value;
}

function authModeFromEnv(): 'stub' | 'manual' {
  const value = (process.env.E2E_AUTH ?? 'stub').toLowerCase();
  if (value === 'stub' || value === 'manual') return value;
  throw new Error(
    `E2E_AUTH must be "stub" or "manual" (received "${process.env.E2E_AUTH}").`,
  );
}

export interface E2EConfig {
  /** Vite preview origin. Default http://localhost:4173 */
  frontendUrl: string;
  /** event-registration API. Default http://localhost:3100 */
  eventApiUrl: string;
  /** articles-api. Default http://localhost:3104 */
  articlesApiUrl: string;
  /** Test-only login/auth stub. Default http://localhost:3101 */
  authStubUrl: string;
  /** `stub` (default) mints tokens locally; `manual` uses a real OAuth login. */
  authMode: 'stub' | 'manual';
  /** When true Playwright starts/reuses the whole stack via webServer. */
  manageStack: boolean;
  /** Directory containing sibling backend checkouts. */
  backendRoot: string;
  /** event-registration checkout used for `go build`. */
  eventBackendDir: string;
  /** articles-api checkout used for `go build`. */
  articlesBackendDir: string;
  /** Host-side DynamoDB Local endpoint used for table setup. */
  dynamoEndpoint: string;
  /** Repository root (the icaa.world checkout). */
  repoRoot: string;
  /** Gitignored storage state written by `bun run e2e:auth:manual`. */
  manualStorageStatePath: string;
  isCI: boolean;
}

const backendRoot = path.resolve(
  envString('E2E_BACKEND_ROOT', path.resolve(repoRoot, '..')),
);

export const config: E2EConfig = {
  frontendUrl: envString('E2E_FRONTEND_URL', 'http://localhost:4173'),
  eventApiUrl: envString('E2E_EVENT_API_URL', 'http://localhost:3100'),
  articlesApiUrl: envString('E2E_ARTICLES_API_URL', 'http://localhost:3104'),
  authStubUrl: envString('E2E_AUTH_STUB_URL', 'http://localhost:3101'),
  authMode: authModeFromEnv(),
  manageStack: envFlag('E2E_MANAGE_STACK', true),
  backendRoot,
  eventBackendDir: path.resolve(
    envString(
      'E2E_EVENT_BACKEND_DIR',
      path.join(backendRoot, 'event-registration'),
    ),
  ),
  articlesBackendDir: path.resolve(
    envString(
      'E2E_ARTICLES_BACKEND_DIR',
      path.join(backendRoot, 'articles-api'),
    ),
  ),
  dynamoEndpoint: envString('E2E_DYNAMO_ENDPOINT', 'http://localhost:8000'),
  repoRoot,
  manualStorageStatePath: path.join(
    repoRoot,
    'e2e',
    '.auth',
    'storage-state.json',
  ),
  isCI: Boolean(process.env.CI),
};

/** Port from a URL, with a clear error when the URL is malformed. */
export function portFromUrl(url: string): number {
  const parsed = new URL(url);
  if (parsed.port !== '') return Number(parsed.port);
  return parsed.protocol === 'https:' ? 443 : 80;
}

export function hostFromUrl(url: string): string {
  return new URL(url).hostname;
}

/**
 * The backends run in Docker and reach the host via host.docker.internal.
 * Local hostnames are rewritten; anything else is left untouched.
 */
export function hostUrlForContainer(url: string): string {
  const parsed = new URL(url);
  if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
    parsed.hostname = 'host.docker.internal';
  }
  return parsed.toString();
}
