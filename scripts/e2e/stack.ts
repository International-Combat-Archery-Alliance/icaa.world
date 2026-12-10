/**
 * Foreground E2E stack for manual use (`bun run e2e:stack`) and for the
 * Playwright webServer fallback.
 *
 * Order matters: auth stub (JWKS) -> backends -> Vite preview. The backends
 * fetch the stub JWKS at boot, so they must not start first.
 *
 * Cleanup only stops services this process started; reused services are left
 * alone. Ctrl-C / SIGTERM stops owned containers and processes and exits.
 */

import {
  cleanupManaged,
  ensureAuthStubRunning,
  ensureBackendRunning,
  ensureInfra,
  ensurePreviewRunning,
  log,
  waitForAuthStub,
  type ManagedService,
} from './lib';

const services: ManagedService[] = [];
let stopping = false;

async function shutdown(code: number): Promise<void> {
  if (stopping) return;
  stopping = true;
  log('stack', `stopping owned services (exit ${code})`);
  await cleanupManaged(services);
  process.exit(code);
}

process.on('SIGINT', () => {
  void shutdown(0);
});
process.on('SIGTERM', () => {
  void shutdown(0);
});

try {
  await ensureInfra();

  services.push(await ensureAuthStubRunning());
  await waitForAuthStub();

  services.push(await ensureBackendRunning('event'));
  services.push(await ensureBackendRunning('articles'));

  services.push(await ensurePreviewRunning());

  log('stack', 'all services healthy; E2E stack is ready');
  for (const service of services) {
    if (!service.running) continue;
    void service.running.proc.exited.then((code) => {
      if (!stopping) {
        console.error(
          `[e2e:stack] owned process ${service.running?.name} exited ` +
            `unexpectedly with code ${code}`,
        );
        void shutdown(1);
      }
    });
  }

  // Signal handlers keep the event loop alive; cleanup happens in shutdown().
  await new Promise<never>(() => {});
} catch (error) {
  console.error('[e2e:stack] failed to start:', error);
  await cleanupManaged(services);
  process.exit(1);
}
