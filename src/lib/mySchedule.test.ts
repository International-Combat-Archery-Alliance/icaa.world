import { describe, expect, it } from 'bun:test';
import type { Game } from '@/api/events';
import {
  gamesOutForTeam,
  gamesOutLabel,
  isGameForTeam,
} from '@/lib/mySchedule';

const TEAM = 'team-a';
const B = 'team-b';
const C = 'team-c';
const D = 'team-d';
const E = 'team-e';

function makeGame({
  gameNo,
  round = 1,
  seq = 1,
  status = 'SCHEDULED',
  sideA = TEAM,
  sideB = B,
  isBye = false,
}: {
  gameNo: number;
  round?: number;
  seq?: number;
  status?: Game['status'];
  sideA?: string | null;
  sideB?: string | null;
  isBye?: boolean;
}): Game {
  return {
    eventId: 'event-1',
    gameNo,
    phase: 'QUALIFYING',
    round,
    seq,
    status,
    sideA: { teamId: sideA, teamName: sideA ?? 'TBD' },
    sideB: {
      teamId: isBye ? null : sideB,
      teamName: isBye ? 'BYE' : (sideB ?? 'TBD'),
      isBye,
    },
    version: 1,
  };
}

describe('gamesOutForTeam', () => {
  it('measures distance from the live game on the field', () => {
    const games = [
      makeGame({ gameNo: 1, seq: 1, status: 'COMPLETED' }),
      makeGame({
        gameNo: 2,
        seq: 2,
        status: 'IN_PROGRESS',
        sideA: C,
        sideB: D,
      }),
      makeGame({ gameNo: 3, seq: 3, sideA: TEAM, sideB: C }),
      makeGame({ gameNo: 4, seq: 4, sideA: B, sideB: D }),
      makeGame({ gameNo: 5, seq: 5, sideA: TEAM, sideB: D }),
    ];

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([
      { gameNo: 3, gamesOut: 1 },
      { gameNo: 5, gamesOut: 3 },
    ]);
  });

  it('falls back to the most recent result when no game is live', () => {
    const games = [
      makeGame({ gameNo: 1, seq: 1, status: 'COMPLETED' }),
      makeGame({ gameNo: 2, seq: 2, status: 'FORFEIT', sideA: B, sideB: C }),
      makeGame({ gameNo: 3, seq: 3, sideA: TEAM, sideB: C }),
      makeGame({ gameNo: 4, seq: 4, sideA: TEAM, sideB: D }),
    ];

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([
      { gameNo: 3, gamesOut: 1 },
      { gameNo: 4, gamesOut: 2 },
    ]);
  });

  it('falls back to the first scheduled game before the event starts', () => {
    const games = [
      makeGame({ gameNo: 1, seq: 1, sideA: B, sideB: C }),
      makeGame({ gameNo: 2, seq: 2, sideA: TEAM, sideB: D }),
      makeGame({ gameNo: 3, seq: 3, sideA: TEAM, sideB: B }),
    ];

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([
      { gameNo: 2, gamesOut: 1 },
      { gameNo: 3, gamesOut: 2 },
    ]);
  });

  it('treats the first scheduled team game as the current game', () => {
    const games = [
      makeGame({ gameNo: 1, seq: 1, sideA: TEAM, sideB: B }),
      makeGame({ gameNo: 2, seq: 2, sideA: C, sideB: D }),
    ];

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([{ gameNo: 1, gamesOut: 0 }]);
  });

  it('does not count byes or cancelled games as field games', () => {
    const games = [
      makeGame({ gameNo: 1, seq: 1, status: 'COMPLETED' }),
      makeGame({
        gameNo: 2,
        seq: 2,
        status: 'BYE',
        sideA: C,
        sideB: null,
        isBye: true,
      }),
      makeGame({ gameNo: 3, seq: 3, status: 'CANCELLED', sideA: D, sideB: E }),
      makeGame({ gameNo: 4, seq: 4, sideA: TEAM, sideB: C }),
    ];

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([{ gameNo: 4, gamesOut: 1 }]);
  });

  it('orders qualifying games before playoff games', () => {
    const games = [
      makeGame({
        gameNo: 2,
        round: 1,
        seq: 1,
        sideA: TEAM,
        sideB: C,
      }),
      makeGame({
        gameNo: 1,
        round: 2,
        seq: 1,
        sideA: TEAM,
        sideB: B,
      }),
    ];
    games[0].phase = 'PLAYOFF';
    games[1].phase = 'PLAYOFF';

    expect(
      gamesOutForTeam(games, TEAM).map(({ game, gamesOut }) => ({
        gameNo: game.gameNo,
        gamesOut,
      })),
    ).toEqual([
      { gameNo: 2, gamesOut: 0 },
      { gameNo: 1, gamesOut: 1 },
    ]);
  });

  it('returns an empty list when the team has no remaining games', () => {
    const games = [
      makeGame({
        gameNo: 1,
        status: 'COMPLETED',
        sideA: B,
        sideB: C,
      }),
    ];

    expect(gamesOutForTeam(games, TEAM)).toEqual([]);
  });
});

describe('gamesOutLabel', () => {
  it('labels the game currently on the field', () => {
    expect(gamesOutLabel(makeGame({ gameNo: 1 }), 0)).toBe('Next game');
  });

  it('uses singular grammar for the next field game', () => {
    expect(gamesOutLabel(makeGame({ gameNo: 2 }), 1)).toBe('1 game out');
  });

  it('labels later games by how many games out they are', () => {
    expect(gamesOutLabel(makeGame({ gameNo: 3 }), 2)).toBe('2 games out');
    expect(gamesOutLabel(makeGame({ gameNo: 4 }), 3)).toBe('3 games out');
  });

  it('leaves live games to the live indicator', () => {
    expect(
      gamesOutLabel(makeGame({ gameNo: 1, status: 'IN_PROGRESS' }), 0),
    ).toBeNull();
  });
});

describe('isGameForTeam', () => {
  it('matches either side of the game', () => {
    expect(isGameForTeam(makeGame({ gameNo: 1 }), TEAM)).toBe(true);
    expect(
      isGameForTeam(makeGame({ gameNo: 1, sideA: B, sideB: TEAM }), TEAM),
    ).toBe(true);
    expect(
      isGameForTeam(makeGame({ gameNo: 1, sideA: C, sideB: D }), TEAM),
    ).toBe(false);
  });
});
