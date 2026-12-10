import { test, expect } from '../support/event-fixtures';
import type { ApiGame, ApiStanding } from '../support/event-client';

/**
 * API contract regression tests through the real event-registration server.
 *
 * These are HTTP tests, not UI tests: they pin routes, status codes, error
 * codes/messages, enum values, and lifecycle invariants that OpenAPI cannot
 * express. No mocks, no Go handler imports.
 *
 * Pinned against backend branch
 * andrewmellen/int-65-tournament-write-model-redesign-phases.
 */
test.describe('event contract @events', () => {
  test('A: phase enum values and PATCH transitions are enforced', async ({
    eventApi,
  }) => {
    const event = await eventApi.createEvent();
    expect(event.status).toBe('SETUP');

    const qualifying = await eventApi.patchEventRaw(event.id, {
      status: 'QUALIFYING',
    });
    expect(qualifying.status()).toBe(200);
    const qualifyingBody = (await qualifying.json()) as {
      event: { status: string };
    };
    expect(qualifyingBody.event.status).toBe('QUALIFYING');

    // PLAYOFFS only begins through a successful bracket commit.
    const directPlayoffs = await eventApi.patchEventRaw(event.id, {
      status: 'PLAYOFFS',
    });
    expect(directPlayoffs.status()).toBe(400);
    expect(await directPlayoffs.json()).toMatchObject({
      code: 'InvalidBody',
      message: 'Invalid event phase transition',
    });

    // Unknown values are rejected by the OpenAPI enum validator before the
    // handler runs, so the error code is InputValidationError.
    const unknownPhase = await eventApi.patchEventRaw(event.id, {
      status: 'NOT_A_PHASE' as never,
    });
    expect(unknownPhase.status()).toBe(400);
    const unknownBody = (await unknownPhase.json()) as { code: string };
    expect(unknownBody.code).toBe('InputValidationError');
  });

  test('B: playoff field size is required before generating the bracket @playoffs', async ({
    eventApi,
  }) => {
    const fixture = await eventApi.seedQualifyingEvent(4);

    expect(fixture.teams).toHaveLength(4);
    expect(fixture.games.filter((g) => g.phase === 'QUALIFYING')).toHaveLength(
      6,
    );
    expect(fixture.games.every((g) => g.status === 'COMPLETED')).toBe(true);
    expect(fixture.event.status).toBe('QUALIFYING');

    const withoutFieldSize = await eventApi.generatePlayoffsRaw(
      fixture.event.id,
    );
    expect(withoutFieldSize.status()).toBe(409);
    expect(await withoutFieldSize.json()).toMatchObject({
      code: 'Conflict',
      message: 'Playoff field size must be set before generating the bracket',
    });

    const withFieldSize = await eventApi.setPlayoffFieldSize(
      fixture.event.id,
      4,
    );
    expect(withFieldSize.playoffFieldSize).toBe(4);

    const generated = await eventApi.generatePlayoffs(fixture.event.id);
    expect(generated).toHaveLength(4);
    expect(generated.every((g) => g.phase === 'PLAYOFF')).toBe(true);

    // 2 semifinals + final + third-place game.
    const semifinals = generated.filter((g) => g.round === 1);
    const thirdPlace = generated.filter(
      (g) => g.prevAOutcome === 'LOSER' && g.prevBOutcome === 'LOSER',
    );
    const finals = generated.filter(
      (g) =>
        g.nextGameId == null &&
        g.loserNextGameId == null &&
        !(g.prevAOutcome === 'LOSER' && g.prevBOutcome === 'LOSER'),
    );
    expect(semifinals).toHaveLength(2);
    expect(thirdPlace).toHaveLength(1);
    expect(finals).toHaveLength(1);

    const afterGenerate = await eventApi.getEvent(fixture.event.id);
    expect(afterGenerate.status).toBe('PLAYOFFS');
  });

  test('C: playoff side override accepts only frozen-field teams and fixed positions @playoffs', async ({
    eventApi,
  }) => {
    // Five qualified teams, four-team bracket: the fifth remains in the frozen
    // qualifying field but is not active in the bracket. The backend rejects a
    // replacement that is still active in another playoff game, so a four-team
    // field would have no eligible replacement team.
    const fixture = await eventApi.seedQualifyingEvent(5);
    expect(fixture.games.filter((g) => g.phase === 'QUALIFYING')).toHaveLength(
      10,
    );

    await eventApi.setPlayoffFieldSize(fixture.event.id, 4);
    await eventApi.generatePlayoffs(fixture.event.id);

    const standings: ApiStanding[] = await eventApi.getStandings(
      fixture.event.id,
    );
    const bracket = await eventApi.getBracket(fixture.event.id);
    const bracketTeamIds = new Set(
      bracket.games.flatMap((game) => [game.sideA.teamId, game.sideB.teamId]),
    );
    const replacement = standings.find(
      (standing) => !bracketTeamIds.has(standing.teamId),
    );
    if (!replacement) {
      throw new Error('Expected a ranked team outside the four-team bracket');
    }

    const games = await eventApi.getGames(fixture.event.id);
    const semifinal = games.find(
      (game) =>
        game.phase === 'PLAYOFF' &&
        game.round === 1 &&
        game.status === 'SCHEDULED',
    );
    if (!semifinal || !semifinal.sideB.teamId) {
      throw new Error('Expected a scheduled semifinal with both sides set');
    }

    const override = await eventApi.putPlayoffSideRaw(
      fixture.event.id,
      semifinal.gameNo,
      {
        round: semifinal.round,
        seq: semifinal.seq,
        sideA: { teamId: replacement.teamId },
        sideB: { teamId: semifinal.sideB.teamId },
        version: semifinal.version,
      },
    );
    expect(override.status()).toBe(200);
    const overridden = (await override.json()) as { game: ApiGame };
    expect(overridden.game.sideA.teamId).toBe(replacement.teamId);
    expect(overridden.game.sideB.teamId).toBe(semifinal.sideB.teamId);
    // Pinned INT-65 behavior: the override stores the replacement team id but
    // does not synthesize a seed for it (the RFC's "seed = qualifying rank"
    // sketch predates ADR-0010's server-owned seeds). Feeder advancement keeps
    // the original seed; a manual override side has no seed.
    expect(overridden.game.sideA.seed ?? null).toBeNull();

    const current = (await eventApi.getGames(fixture.event.id)).find(
      (game) => game.gameNo === semifinal.gameNo,
    );
    if (!current || !current.sideB.teamId) {
      throw new Error('Expected the overridden semifinal to remain readable');
    }

    // A team outside the frozen qualifying field is rejected as invalid input.
    const notInField = await eventApi.putPlayoffSideRaw(
      fixture.event.id,
      current.gameNo,
      {
        round: current.round,
        seq: current.seq,
        sideA: { teamId: '00000000-0000-4000-8000-000000000000' },
        sideB: { teamId: current.sideB.teamId },
        version: current.version,
      },
    );
    expect(notInField.status()).toBe(400);
    expect(await notInField.json()).toMatchObject({
      code: 'InvalidBody',
      message: 'replacement team is not in the frozen qualifying field',
    });

    // Bracket position is graph identity, not schedule metadata.
    const changedRound = await eventApi.putPlayoffSideRaw(
      fixture.event.id,
      current.gameNo,
      {
        round: current.round + 1,
        seq: current.seq,
        sideA: { teamId: current.sideA.teamId },
        sideB: { teamId: current.sideB.teamId },
        version: current.version,
      },
    );
    expect(changedRound.status()).toBe(409);
    expect(await changedRound.json()).toMatchObject({
      code: 'Conflict',
      message: 'Playoff round and position are fixed by the bracket',
    });

    const changedSeq = await eventApi.putPlayoffSideRaw(
      fixture.event.id,
      current.gameNo,
      {
        round: current.round,
        seq: current.seq + 1,
        sideA: { teamId: current.sideA.teamId },
        sideB: { teamId: current.sideB.teamId },
        version: current.version,
      },
    );
    expect(changedSeq.status()).toBe(409);
    expect(await changedSeq.json()).toMatchObject({
      code: 'Conflict',
      message: 'Playoff round and position are fixed by the bracket',
    });
  });
});
