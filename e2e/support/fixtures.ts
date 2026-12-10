import fs from 'node:fs';
import {
  test as base,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { config } from './config';

/**
 * Shared E2E fixtures. Other specs should do:
 *
 *   import { test, expect, e2eName } from '../support/fixtures';
 *
 * and may extend the exported `test` with their own service clients. Keep
 * this surface stable.
 *
 * Fixtures:
 *   runId       unique short id for this test, e.g. "m1abc2-x7k9p"
 *   adminToken  stub-minted admin JWT (`/test-token`) or the token from
 *               `e2e/.auth/storage-state.json` in manual mode
 *   adminPage   Chromium page with the ICAA_ACCESS_TOKEN cookie and seeded
 *               localStorage (`authStatusV2` / `userInfoV2`) so a hard load
 *               of `/admin` does not bounce while the session query resolves
 *   apiContext  APIRequestContext with `Authorization: Bearer adminToken`
 *               against the event API; pass absolute URLs for other services
 *
 * The API fixtures are intentionally thin: other workers build service
 * clients on top. Note for event PATCH writes: send only the writable Event
 * shape. Strip `id`, `version`, `signUpStats`, and `championTeamId` or the
 * OpenAPI validator rejects the body.
 *
 * Manual mode (`E2E_AUTH=manual`) uses `bun run e2e:auth:manual` against a
 * real login-backed stack; it is never exercised by the stub suite.
 */

export { expect } from '@playwright/test';

interface Fixtures {
  runId: string;
  adminToken: string;
  adminPage: Page;
  apiContext: APIRequestContext;
}

interface TokenPayload {
  email?: string;
  roles?: string[];
  picture?: string;
  exp?: number;
}

function decodeTokenPayload(token: string): TokenPayload {
  const [, payload] = token.split('.');
  if (!payload) return {};
  try {
    return JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as TokenPayload;
  } catch {
    return {};
  }
}

function manualTokenFromStorageState(path: string): string {
  if (!fs.existsSync(path)) {
    throw new Error(
      `E2E_AUTH=manual but ${path} does not exist. Run ` +
        '`bun run e2e:auth:manual` first (headed Chromium; requires a real ' +
        'Google login against a full-dev stack).',
    );
  }
  const state = JSON.parse(fs.readFileSync(path, 'utf8')) as {
    cookies?: { name: string; value: string }[];
  };
  const cookie = state.cookies?.find(
    (entry) => entry.name === 'ICAA_ACCESS_TOKEN',
  );
  if (!cookie?.value) {
    throw new Error(
      `No ICAA_ACCESS_TOKEN cookie in ${path}. Re-run ` +
        '`bun run e2e:auth:manual`.',
    );
  }
  return cookie.value;
}

export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires destructuring.
  runId: async ({}, use) => {
    const runId = `${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    await use(runId);
  },

  adminToken: async ({ request }, use) => {
    if (config.authMode === 'manual') {
      await use(manualTokenFromStorageState(config.manualStorageStatePath));
      return;
    }

    const response = await request.get(`${config.authStubUrl}/test-token`, {
      params: { roles: 'ADMIN' },
    });
    if (!response.ok()) {
      throw new Error(
        `Failed to mint an admin token from the auth stub at ` +
          `${config.authStubUrl}/test-token (${response.status()}). ` +
          'Is the E2E stack running?',
      );
    }
    const body = (await response.json()) as { token?: string };
    if (!body.token) {
      throw new Error('Auth stub /test-token response did not include a token');
    }
    await use(body.token);
  },

  apiContext: async ({ playwright, adminToken }, use) => {
    const context = await playwright.request.newContext({
      baseURL: config.eventApiUrl,
      extraHTTPHeaders: {
        Authorization: `Bearer ${adminToken}`,
      },
    });
    await use(context);
    await context.dispose();
  },

  adminPage: async ({ browser, adminToken }, use) => {
    const storageState =
      config.authMode === 'manual' ? config.manualStorageStatePath : undefined;

    const context = await browser.newContext({
      baseURL: config.frontendUrl,
      storageState,
    });

    // Google OAuth is third-party noise in E2E; block it so a missing
    // network does not stall the page.
    await context.route('https://accounts.google.com/**', (route) =>
      route.abort(),
    );

    if (config.authMode === 'stub') {
      const claims = decodeTokenPayload(adminToken);
      const expiresAt =
        claims.exp !== undefined
          ? new Date(claims.exp * 1000).toISOString()
          : new Date(Date.now() + 60 * 60 * 1000).toISOString();
      const userInfo = {
        userEmail: claims.email ?? 'e2e-admin@icaa.world',
        roles: claims.roles ?? ['ADMIN'],
        expiresAt,
        profilePicURL: claims.picture ?? '',
      };

      await context.addCookies([
        {
          name: 'ICAA_ACCESS_TOKEN',
          value: adminToken,
          domain: new URL(config.frontendUrl).hostname,
          path: '/',
          httpOnly: true,
          secure: false,
          sameSite: 'Strict',
          expires: Math.floor(new Date(expiresAt).getTime() / 1000),
        },
      ]);

      // Seed the cached session so a hard load of /admin is authenticated
      // immediately (AdminOnlyRoute does not wait for the session query).
      await context.addInitScript(
        (seed) => {
          window.localStorage.setItem('authStatusV2', seed.authStatus);
          window.localStorage.setItem('userInfoV2', seed.userInfo);
        },
        {
          authStatus: JSON.stringify('authenticated'),
          userInfo: JSON.stringify(userInfo),
        },
      );
    }

    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});

/** Build a unique, human-readable data name: `E2E <runId> <label>`. */
export function e2eName(runId: string, label: string): string {
  return `E2E ${runId} ${label}`;
}
