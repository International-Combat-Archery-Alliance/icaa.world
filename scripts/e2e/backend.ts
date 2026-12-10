/**
 * Playwright webServer entry point for a backend service.
 *
 * Usage: bun scripts/e2e/backend.ts event|articles
 *
 * Waits for the auth stub (the API fetches JWKS at boot), ensures the shared
 * DynamoDB infra/table, then starts the binary in Docker on the icaa-shared
 * network. Reuses a healthy, stub-trusting backend; otherwise fails clearly
 * instead of touching a foreign process.
 */

import {
  cleanupManaged,
  ensureBackendRunning,
  ensureInfra,
  holdUntilSignal,
  log,
  superviseProcess,
  waitForAuthStub,
  type BackendKind,
} from './lib';

const kind = process.argv[2];
if (kind !== 'event' && kind !== 'articles') {
  throw new Error('usage: bun scripts/e2e/backend.ts event|articles');
}

await ensureInfra();
await waitForAuthStub();

const service = await ensureBackendRunning(kind as BackendKind);
if (!service.running) {
  log(kind, 'reusing existing backend; holding for the test run');
  await holdUntilSignal(async () => {});
} else {
  await superviseProcess(service.running, async () => {
    await cleanupManaged([service]);
  });
}
