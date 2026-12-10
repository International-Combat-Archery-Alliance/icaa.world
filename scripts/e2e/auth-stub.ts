/**
 * Playwright webServer entry point for the test-only auth stub.
 * Reuses an already-healthy stub; otherwise starts one and supervises it.
 */

import {
  ensureAuthStubRunning,
  holdUntilSignal,
  log,
  stopProcess,
  superviseProcess,
} from './lib';

const service = await ensureAuthStubRunning();
const running = service.running;

if (!running) {
  log('auth-stub', 'reusing existing stub; holding for the test run');
  await holdUntilSignal(async () => {});
} else {
  await superviseProcess(running, async () => {
    await stopProcess(running);
  });
}
