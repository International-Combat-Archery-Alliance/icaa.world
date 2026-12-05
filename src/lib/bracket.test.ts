import { describe, expect, it } from 'bun:test';
import type { Game, GameSide, PlayoffPlacement } from '@/api/events';
import {
  buildBracketColumns,
  championSide,
  getBracketChampion,
  getFinalGame,
  getGameWinnerSide,
  getGameWinnerTeamId,
  isByeGame,
  isTbdSide,
  isThirdPlaceGame,
  orderPlacement,
  sideLabel,
  THIRD_PLACE_LABEL,
} from '@/lib/bracket';

const EVENT_ID = 'event-1';

function teamSide(team: number): GameSide {
  return { teamId: `team-${team}`, teamName: `Team ${team}`, isBye: false };
}

function byeSide(): GameSide {
  return { teamId: null, teamName: null, isBye: true };
}

function game(
  overrides: Partial<Game> &
    Pick<Game, 'gameNo' | 'round' | 'seq' | 'sideA' | 'sideB'>,
): Game {
  return {
    eventId: EVENT_ID,
    phase: 'PLAYOFF',
    status: 'SCHEDULED',
    version: 1,
    ...overrides,
  };
}

function eightTeamBracket(): Game[] {
  const firstRound = [
    game({
      gameNo: 1,
      round: 1,
      seq: 1,
      sideA: teamSide(1),
      sideB: teamSide(8),
      nextGameId: 'game-5',
      nextGameSlot: 'A',
    }),
    game({
      gameNo: 2,
      round: 1,
      seq: 2,
      sideA: teamSide(4),
      sideB: teamSide(5),
      nextGameId: 'game-5',
      nextGameSlot: 'B',
    }),
    game({
      gameNo: 3,
      round: 1,
      seq: 3,
      sideA: teamSide(3),
      sideB: teamSide(6),
      nextGameId: 'game-6',
      nextGameSlot: 'A',
    }),
    game({
      gameNo: 4,
      round: 1,
      seq: 4,
      sideA: teamSide(2),
      sideB: teamSide(7),
      nextGameId: 'game-6',
      nextGameSlot: 'B',
    }),
  ];
  const semifinals = [
    game({
      gameNo: 5,
      round: 2,
      seq: 1,
      sideA: { teamId: null, teamName: null, isBye: false },
      sideB: { teamId: null, teamName: null, isBye: false },
      prevAId: 'game-1',
      prevBId: 'game-2',
      nextGameId: 'game-7',
      nextGameSlot: 'A',
      loserNextGameId: 'game-8',
      loserNextGameSlot: 'A',
    }),
    game({
      gameNo: 6,
      round: 2,
      seq: 2,
      sideA: { teamId: null, teamName: null, isBye: false },
      sideB: { teamId: null, teamName: null, isBye: false },
      prevAId: 'game-3',
      prevBId: 'game-4',
      nextGameId: 'game-7',
      nextGameSlot: 'B',
      loserNextGameId: 'game-8',
      loserNextGameSlot: 'B',
    }),
  ];
  const final = game({
    gameNo: 7,
    round: 3,
    seq: 1,
    sideA: { teamId: null, teamName: null, isBye: false },
    sideB: { teamId: null, teamName: null, isBye: false },
    prevAId: 'game-5',
    prevBId: 'game-6',
  });
  const thirdPlace = game({
    gameNo: 8,
    round: 4,
    seq: 1,
    sideA: { teamId: null, teamName: null, isBye: false },
    sideB: { teamId: null, teamName: null, isBye: false },
    prevAId: 'game-5',
    prevAOutcome: 'LOSER',
    prevBId: 'game-6',
    prevBOutcome: 'LOSER',
  });
  return [...firstRound, ...semifinals, final, thirdPlace];
}

describe('buildBracketColumns', () => {
  it('folds an eight-team bracket into ordered round columns plus third place', () => {
    const columns = buildBracketColumns(eightTeamBracket());

    expect(columns).toHaveLength(4);
    expect(columns.map((column) => column.label)).toEqual([
      'Round 1',
      'Semifinals',
      'Final',
      THIRD_PLACE_LABEL,
    ]);
    expect(columns.map((column) => column.kind)).toEqual([
      'round',
      'round',
      'round',
      'third-place',
    ]);
    expect(columns.map((column) => column.games.length)).toEqual([4, 2, 1, 1]);
    expect(columns[0].games.map((columnGame) => columnGame.gameNo)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(columns[3].round).toBe(4);
  });

  it('orders games by seq even when the input list is shuffled', () => {
    const games = eightTeamBracket();
    const shuffled = [
      games[5],
      games[0],
      games[7],
      games[2],
      games[4],
      games[1],
      games[6],
      games[3],
    ];

    const columns = buildBracketColumns(shuffled);

    expect(columns[0].games.map((columnGame) => columnGame.seq)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(columns[1].games.map((columnGame) => columnGame.gameNo)).toEqual([
      5, 6,
    ]);
  });
});

describe('bye and TBD sides', () => {
  it('classifies a bye game and labels its empty side', () => {
    const byeGame = game({
      gameNo: 1,
      round: 1,
      seq: 1,
      status: 'BYE',
      sideA: teamSide(1),
      sideB: byeSide(),
    });

    expect(isByeGame(byeGame)).toBe(true);
    expect(sideLabel(byeGame.sideB)).toBe('BYE');
    expect(getGameWinnerSide(byeGame)).toBe('A');
    expect(getGameWinnerTeamId(byeGame)).toBe('team-1');
  });

  it('treats a null team as TBD and not as a bye', () => {
    const tbdSide: GameSide = { teamId: null, teamName: null, isBye: false };
    const scheduled = game({
      gameNo: 2,
      round: 1,
      seq: 2,
      sideA: tbdSide,
      sideB: teamSide(4),
    });

    expect(isTbdSide(tbdSide)).toBe(true);
    expect(sideLabel(tbdSide)).toBe('TBD');
    expect(isByeGame(scheduled)).toBe(false);
  });
});

describe('third place and final classification', () => {
  it('identifies the third-place game and excludes it from the final', () => {
    const games = eightTeamBracket();
    const thirdPlace = games.find((entry) => entry.gameNo === 8);

    expect(thirdPlace && isThirdPlaceGame(thirdPlace)).toBe(true);
    expect(isThirdPlaceGame(games[0])).toBe(false);
    expect(getFinalGame(games)?.gameNo).toBe(7);
  });
});

describe('winner and champion classification', () => {
  it('picks the higher score, the non-forfeiting side, or no winner', () => {
    const completed = game({
      gameNo: 1,
      round: 1,
      seq: 1,
      status: 'COMPLETED',
      sideA: teamSide(1),
      sideB: teamSide(2),
      scoreA: 7,
      scoreB: 3,
    });
    const forfeit = game({
      gameNo: 2,
      round: 1,
      seq: 2,
      status: 'FORFEIT',
      sideA: teamSide(3),
      sideB: teamSide(4),
      forfeitSide: 'A',
    });
    const scheduled = game({
      gameNo: 3,
      round: 1,
      seq: 3,
      sideA: teamSide(5),
      sideB: teamSide(6),
    });

    expect(getGameWinnerSide(completed)).toBe('A');
    expect(getGameWinnerTeamId(completed)).toBe('team-1');
    expect(getGameWinnerSide(forfeit)).toBe('B');
    expect(getGameWinnerTeamId(forfeit)).toBe('team-4');
    expect(getGameWinnerSide(scheduled)).toBeNull();
  });

  it('uses the server champion when present and falls back to the final winner', () => {
    const games = eightTeamBracket();
    const final = games.find((entry) => entry.gameNo === 7);
    if (!final) {
      throw new Error('fixture is missing the final');
    }
    final.status = 'COMPLETED';
    final.scoreA = 5;
    final.scoreB = 2;
    final.sideA = teamSide(1);
    final.sideB = teamSide(2);

    expect(getBracketChampion(games, 'team-1')).toEqual({
      teamId: 'team-1',
      teamName: 'Team 1',
    });
    expect(getBracketChampion(games)).toEqual({
      teamId: 'team-1',
      teamName: 'Team 1',
    });
    expect(getBracketChampion(games, 'team-2')?.teamName).toBe('Team 2');
  });

  it('finds a champion name in an earlier game when the final is stale', () => {
    // The final's sides are still TBD, but team-3 appears in round one.
    expect(getBracketChampion(eightTeamBracket(), 'team-3')).toEqual({
      teamId: 'team-3',
      teamName: 'Team 3',
    });
  });

  it('falls back to the team id when the champion is in no game', () => {
    expect(getBracketChampion(eightTeamBracket(), 'team-99')).toEqual({
      teamId: 'team-99',
      teamName: 'team-99',
    });
  });
});

describe('champion side highlighting', () => {
  it('uses the server champion on the final when the score is not settled', () => {
    const final = game({
      gameNo: 7,
      round: 3,
      seq: 1,
      sideA: teamSide(1),
      sideB: teamSide(2),
    });

    expect(championSide(final, 'sideA', true, 'team-1')).toBe(true);
    expect(championSide(final, 'sideB', true, 'team-1')).toBe(false);
    // Outside the final, the same team is not highlighted.
    expect(championSide(final, 'sideA', false, 'team-1')).toBe(false);
  });

  it('does not mark the champion on an earlier game', () => {
    const semifinal = game({
      gameNo: 5,
      round: 2,
      seq: 1,
      sideA: teamSide(1),
      sideB: teamSide(4),
    });

    expect(championSide(semifinal, 'sideA', false, 'team-1')).toBe(false);
  });

  it('marks no non-champion on the final', () => {
    const final = game({
      gameNo: 7,
      round: 3,
      seq: 1,
      sideA: teamSide(1),
      sideB: teamSide(2),
    });

    expect(championSide(final, 'sideB', true, 'team-1')).toBe(false);
  });

  it('falls back to the final winner when no champion is named', () => {
    const final = game({
      gameNo: 7,
      round: 3,
      seq: 1,
      status: 'COMPLETED',
      sideA: teamSide(1),
      sideB: teamSide(2),
      scoreA: 5,
      scoreB: 2,
    });

    expect(championSide(final, 'sideA', true, null)).toBe(true);
    expect(championSide(final, 'sideB', true, null)).toBe(false);
  });

  it('never highlights a bye or TBD side', () => {
    const byeGame = game({
      gameNo: 1,
      round: 1,
      seq: 1,
      status: 'BYE',
      sideA: teamSide(1),
      sideB: byeSide(),
    });
    const tbdGame = game({
      gameNo: 2,
      round: 1,
      seq: 2,
      sideA: { teamId: null, teamName: null, isBye: false },
      sideB: teamSide(2),
    });

    expect(championSide(byeGame, 'sideB', true, 'team-1')).toBe(false);
    expect(championSide(tbdGame, 'sideA', true, 'team-1')).toBe(false);
  });
});

describe('orderPlacement', () => {
  it('passes the server placement order through unchanged', () => {
    const placement: PlayoffPlacement[] = [
      { teamId: 'team-3', teamName: 'Team 3', placement: 3, qualifyingRank: 3 },
      { teamId: 'team-1', teamName: 'Team 1', placement: 1, qualifyingRank: 1 },
      { teamId: 'team-2', teamName: 'Team 2', placement: 2, qualifyingRank: 2 },
    ];

    const ordered = orderPlacement(placement);

    expect(ordered).toEqual(placement);
    expect(ordered).not.toBe(placement);
  });
});
