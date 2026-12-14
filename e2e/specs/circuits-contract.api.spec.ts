import { test, expect } from '../support/circuits-fixtures';

/**
 * API contract regression tests through the real circuit routes on the local
 * event-registration server.
 *
 * These are HTTP tests, not UI tests: they pin routes, status codes, error
 * codes/messages, response shapes, and the scoring invariants OpenAPI cannot
 * express. No mocks, no Go handler imports.
 *
 * Points semantics pinned here:
 * - points are frozen when an event is finalized, from the circuit's
 *   `defaultPoints` and the event's `circuitPointsOverride` (override wins),
 * - standings aggregate over the circuit's current member events, ranked by
 *   points desc, then best placement asc,
 * - changing the circuit table or clearing the override afterwards does not
 *   rewrite history.
 */

const CIRCUIT_DATES = {
  startDate: '2026-01-01T00:00:00.000Z',
  endDate: '2026-12-01T00:00:00.000Z',
};

test.describe('circuit contract @circuits', () => {
  test('A: create trims the name and rejects invalid bodies', async ({
    circuitApi,
    apiContext,
  }) => {
    const requested = `  E2E ${circuitApi.runId} Circuit Trim  `;
    const created = await circuitApi.createCircuit({ name: requested });

    expect(typeof created.id).toBe('string');
    expect(created.id.length).toBeGreaterThan(0);
    expect(created.version).toBe(1);
    expect(created.status).toBe('PLANNED');
    expect(created.name).toBe(requested.trim());

    // A 2-character name never reaches the domain: the OpenAPI schema's
    // minLength (3) rejects it first.
    const schemaShort = await apiContext.post('/events/v1/circuits', {
      data: {
        name: 'ab',
        ...CIRCUIT_DATES,
        defaultPoints: { '1': 100 },
      },
    });
    expect(schemaShort.status()).toBe(400);
    expect(await schemaShort.json()).toMatchObject({
      code: 'InputValidationError',
    });

    // Whitespace padding passes the schema's raw length, so the trimmed name
    // is what the domain rejects.
    const trimmedShort = await apiContext.post('/events/v1/circuits', {
      data: {
        name: '  ab  ',
        ...CIRCUIT_DATES,
        defaultPoints: { '1': 100 },
      },
    });
    expect(trimmedShort.status()).toBe(400);
    expect(await trimmedShort.json()).toMatchObject({
      code: 'InvalidBody',
      message: 'circuit name must be 3..100 characters',
    });

    const noPoints = await apiContext.post('/events/v1/circuits', {
      data: {
        name: `E2E ${circuitApi.runId} Circuit No Points`,
        ...CIRCUIT_DATES,
        defaultPoints: {},
      },
    });
    expect(noPoints.status()).toBe(400);
    expect(await noPoints.json()).toMatchObject({
      code: 'InvalidBody',
      message: 'circuit default points are required',
    });
  });

  test('B: list includes the circuit and detail returns its events', async ({
    circuitApi,
  }) => {
    const created = await circuitApi.createCircuit();

    const list = await circuitApi.listCircuits();
    expect(list.map((circuit) => circuit.id)).toContain(created.id);

    const detail = await circuitApi.getCircuit(created.id);
    expect(detail).toMatchObject({
      id: created.id,
      name: created.name,
      version: 1,
      status: 'PLANNED',
    });
    // Only the detail route populates `events`; a new circuit has none.
    expect(detail.events).toEqual([]);
  });

  test('C: update increments version and stale writes conflict', async ({
    circuitApi,
  }) => {
    const created = await circuitApi.createCircuit();
    const renamed = `${created.name} Renamed`;

    const updated = await circuitApi.patchCircuit(created.id, {
      name: renamed,
    });
    expect(updated.version).toBe(2);
    expect(updated.name).toBe(renamed);

    // The first write already advanced the version; a PATCH that still sends
    // the create version must not apply.
    const stale = await circuitApi.patchCircuitRaw(created.id, {
      version: 1,
      name: `${renamed} Stale`,
    });
    expect(stale.status()).toBe(409);
    expect(await stale.json()).toMatchObject({
      code: 'Conflict',
      message: 'Circuit changed concurrently; refetch and retry',
    });

    const afterConflict = await circuitApi.getCircuit(created.id);
    expect(afterConflict.version).toBe(2);
    expect(afterConflict.name).toBe(renamed);
  });

  test('D: standings use the event override and freeze at finalize', async ({
    eventApi,
    circuitApi,
  }) => {
    const circuit = await circuitApi.createCircuit({
      defaultPoints: { '1': 100, '2': 80, '3': 65, '4': 55 },
    });
    const override: Record<string, number> = {
      '1': 40,
      '2': 30,
      '3': 20,
      '4': 10,
    };

    const seeded = await eventApi.seedFinalizedEvent(4, {
      circuitId: circuit.id,
      pointsOverride: override,
    });

    const standings = await circuitApi.getCircuitStandings(circuit.id);
    expect(standings).toHaveLength(4);
    expect(standings.map((row) => row.points)).toEqual([40, 30, 20, 10]);
    expect(standings.map((row) => row.bestPlacement)).toEqual([1, 2, 3, 4]);

    const teamIds = new Set(seeded.teams.map((team) => team.id));
    for (const row of standings) {
      expect(teamIds.has(row.teamId)).toBe(true);
      if (row.bestPlacement === null) {
        throw new Error(`Team ${row.teamId} unexpectedly has no placement`);
      }
      // Override wins over the circuit default for every placement.
      expect(row.points).toBe(override[String(row.bestPlacement)]);
    }

    // Freeze check: change the circuit table and drop the event override, then
    // read again. Frozen results must not be recomputed.
    const repoints = await circuitApi.patchCircuit(circuit.id, {
      defaultPoints: { '1': 5, '2': 4, '3': 3, '4': 2 },
    });
    expect(repoints.defaultPoints).toEqual({
      '1': 5,
      '2': 4,
      '3': 3,
      '4': 2,
    });

    // The shipped Event request schema does not mark `circuitPointsOverride`
    // nullable, so the override is cleared by omitting it (an explicit `null`
    // is rejected by the OpenAPI validator) rather than sending null.
    const cleared = await eventApi.patchEvent(seeded.eventId, {
      circuitPointsOverride: undefined,
    });
    expect(cleared.circuitId).toBe(circuit.id);
    expect(cleared.circuitPointsOverride ?? null).toBeNull();

    const frozen = await circuitApi.getCircuitStandings(circuit.id);
    expect(frozen.map((row) => row.points)).toEqual([40, 30, 20, 10]);
    expect(frozen.map((row) => row.bestPlacement)).toEqual([1, 2, 3, 4]);
  });
});
