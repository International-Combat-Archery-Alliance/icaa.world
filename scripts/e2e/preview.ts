/**
 * Playwright webServer entry point for the Vite preview build.
 * Reuses an already-healthy preview; otherwise builds if needed and serves
 * `dist-e2e` on the configured frontend URL.
 */

import {
  cleanupManaged,
  ensurePreviewRunning,
  holdUntilSignal,
  log,
  superviseProcess,
} from './lib';

const service = await ensurePreviewRunning();
if (!service.running) {
  log('preview', 'reusing existing preview; holding for the test run');
  await holdUntilSignal(async () => {});
} else {
  await superviseProcess(service.running, async () => {
    await cleanupManaged([service]);
  });
}
