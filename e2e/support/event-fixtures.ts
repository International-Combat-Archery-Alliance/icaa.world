import { test as base } from './fixtures';
import { createEventClient, type EventApiClient } from './event-client';

/**
 * Event API fixtures.
 *
 * Extends the shared harness with a typed event client built over the admin
 * `apiContext` (bearer token already attached) and the per-test `runId`.
 *
 *   import { test, expect } from '../support/event-fixtures';
 *
 * Every seeded event/team name is prefixed with `E2E <runId>` so a shared
 * DynamoDB table cannot make two runs collide.
 */

interface EventFixtures {
  eventApi: EventApiClient;
}

export const test = base.extend<EventFixtures>({
  eventApi: async ({ apiContext, adminToken, runId }, use) => {
    await use(
      createEventClient({
        request: apiContext,
        runId,
        token: adminToken,
      }),
    );
  },
});

export { expect } from './fixtures';
export type { EventApiClient } from './event-client';
