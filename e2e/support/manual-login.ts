/**
 * Optional REAL OAuth debugging path.
 *
 * This is NOT part of the normal stub suite. Use it only when you have a
 * reused full-dev stack whose backends trust the real login service:
 *
 *   E2E_FRONTEND_URL=http://localhost:5173 bun run e2e:auth:manual
 *
 * A headed Chromium opens the site. Complete Google login yourself; this
 * script never automates credentials and never touches 1Password. Once the
 * `ICAA_ACCESS_TOKEN` cookie and `authStatusV2` / `userInfoV2` localStorage
 * keys are present it saves Playwright storage state to
 * `e2e/.auth/storage-state.json` (gitignored) and exits.
 *
 * Then run UI specs with:
 *   E2E_AUTH=manual E2E_MANAGE_STACK=0 bun run test:e2e
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { config } from './config';

const timeoutMs = Number(
  process.env.E2E_MANUAL_LOGIN_TIMEOUT_MS ?? 10 * 60_000,
);

fs.mkdirSync(path.dirname(config.manualStorageStatePath), { recursive: true });

console.log(
  `[e2e-manual-login] opening ${config.frontendUrl} in headed Chromium.\n` +
    'Complete the Google login in that window. Waiting for the session...',
);

const browser = await chromium.launch({ headless: false });
try {
  const context = await browser.newContext({ baseURL: config.frontendUrl });
  const page = await context.newPage();
  await page.goto(config.frontendUrl);

  const deadline = Date.now() + timeoutMs;
  let authenticated = false;
  while (Date.now() < deadline) {
    const cookies = await context.cookies();
    const hasAccessCookie = cookies.some(
      (cookie) => cookie.name === 'ICAA_ACCESS_TOKEN' && cookie.value !== '',
    );
    const storage = await page.evaluate(() => ({
      authStatus: window.localStorage.getItem('authStatusV2'),
      userInfo: window.localStorage.getItem('userInfoV2'),
    }));
    if (hasAccessCookie && storage.authStatus && storage.userInfo) {
      authenticated = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }

  if (!authenticated) {
    throw new Error(
      `Timed out after ${Math.round(timeoutMs / 1000)}s waiting for a real ` +
        'login. Nothing was saved.',
    );
  }

  await context.storageState({ path: config.manualStorageStatePath });
  console.log(
    `[e2e-manual-login] saved storage state to ${config.manualStorageStatePath}`,
  );
  await context.close();
} finally {
  await browser.close();
}
