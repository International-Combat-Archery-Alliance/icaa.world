import { defineConfig, devices } from '@playwright/test';
import { config } from './e2e/support/config';

/**
 * ICAA E2E harness.
 *
 * Local-only: every URL comes from `e2e/support/config.ts` and defaults to
 * localhost. No production hostnames are referenced here.
 *
 * With `E2E_MANAGE_STACK=1` (default) Playwright owns the stack through
 * webServer entries in dependency order:
 *   auth stub (JWKS) -> event/articles APIs -> Vite preview.
 * `reuseExistingServer` is enabled off CI; if a port is occupied by a foreign
 * or unhealthy process, the lifecycle scripts fail with a clear message
 * instead of killing it.
 *
 * `workers: 1` is deliberate: all specs share one local DynamoDB table. Tests
 * must isolate by unique names (`E2E <runId> ...`), not by database.
 */
export default defineConfig({
  testDir: './e2e/specs',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'api',
      testMatch: /.*\.api\.spec\.ts$/,
      use: {
        baseURL: config.eventApiUrl,
      },
    },
    {
      name: 'chromium',
      testIgnore: /.*\.api\.spec\.ts$/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: config.frontendUrl,
      },
    },
  ],
  webServer: config.manageStack
    ? [
        {
          name: 'auth-stub',
          command: 'bun scripts/e2e/auth-stub.ts',
          url: `${config.authStubUrl}/health`,
          reuseExistingServer: !config.isCI,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
          timeout: 120_000,
        },
        {
          name: 'event-api',
          command: 'bun scripts/e2e/backend.ts event',
          url: `${config.eventApiUrl}/events/v1`,
          reuseExistingServer: !config.isCI,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
          timeout: 240_000,
        },
        {
          name: 'articles-api',
          command: 'bun scripts/e2e/backend.ts articles',
          url: `${config.articlesApiUrl}/articles/v1?limit=1`,
          reuseExistingServer: !config.isCI,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
          timeout: 240_000,
        },
        {
          name: 'vite-preview',
          command: 'bun scripts/e2e/preview.ts',
          url: config.frontendUrl,
          reuseExistingServer: !config.isCI,
          gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
          timeout: 240_000,
        },
      ]
    : undefined,
});
