import { createCircuitsClient, type CircuitApiClient } from './circuits-client';
import { createEventClient, type EventApiClient } from './event-client';
import { test as base } from './fixtures';

/**
 * Circuit API fixtures.
 *
 * Extends the shared harness with both clients a circuit contract needs: the
 * circuit client itself and the event client that attaches events to a
 * circuit. Both are built over the admin `apiContext` (bearer token already
 * attached) and the per-test `runId`.
 *
 *   import { test, expect } from '../support/circuits-fixtures';
 *
 * Every seeded circuit/event/team name is prefixed with `E2E <runId>` so a
 * shared DynamoDB table cannot make two runs collide.
 */

interface CircuitFixtures {
  eventApi: EventApiClient;
  circuitApi: CircuitApiClient;
}

export const test = base.extend<CircuitFixtures>({
  eventApi: async ({ apiContext, adminToken, runId }, use) => {
    await use(
      createEventClient({
        request: apiContext,
        runId,
        token: adminToken,
      }),
    );
  },
  circuitApi: async ({ apiContext, adminToken, runId }, use) => {
    await use(
      createCircuitsClient({
        request: apiContext,
        runId,
        token: adminToken,
      }),
    );
  },
});

export { expect } from './fixtures';
export type { EventApiClient } from './event-client';
export type {
  ApiCircuit,
  ApiCircuitStanding,
  CircuitApiClient,
  CircuitStatus,
} from './circuits-client';
