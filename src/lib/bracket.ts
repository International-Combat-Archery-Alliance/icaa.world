import type { Game, GameSide, PlayoffPlacement } from '@/api/events';

export interface BracketColumn {
  key: string;
  round: number;
  kind: 'round' | 'third-place';
  label: string;
  games: Game[];
}

export interface BracketChampion {
  teamId: string;
  teamName: string;
}

export const THIRD_PLACE_LABEL = '3rd Place Game';

function byRoundOrder(a: Game, b: Game): number {
  return a.round - b.round || a.seq - b.seq || a.gameNo - b.gameNo;
}

function bySeq(a: Game, b: Game): number {
  return a.seq - b.seq || a.gameNo - b.gameNo;
}

export function isThirdPlaceGame(game: Game): boolean {
  return game.prevAOutcome === 'LOSER' && game.prevBOutcome === 'LOSER';
}

export function isByeGame(game: Game): boolean {
  return (
    game.status === 'BYE' ||
    game.sideA.isBye === true ||
    game.sideB.isBye === true
  );
}

export function isTbdSide(side: GameSide): boolean {
  return !side.isBye && side.teamId == null;
}

export function sideLabel(side: GameSide): string {
  if (side.isBye) {
    return 'BYE';
  }
  return side.teamName ?? 'TBD';
}

/**
 * The winning side of a resolved game. Completed games compare scores,
 * forfeits pick the side that did not forfeit, and byes advance the real team.
 * Live, scheduled, cancelled, and tied games have no winner to emphasise.
 */
export function getGameWinnerSide(game: Game): 'A' | 'B' | null {
  switch (game.status) {
    case 'COMPLETED':
      if (game.scoreA == null || game.scoreB == null) {
        return null;
      }
      if (game.scoreA === game.scoreB) {
        return null;
      }
      return game.scoreA > game.scoreB ? 'A' : 'B';
    case 'FORFEIT':
      if (game.forfeitSide === 'A') {
        return 'B';
      }
      if (game.forfeitSide === 'B') {
        return 'A';
      }
      return null;
    case 'BYE':
      if (game.sideA.isBye && game.sideB.teamId != null) {
        return 'B';
      }
      if (game.sideB.isBye && game.sideA.teamId != null) {
        return 'A';
      }
      return null;
    default:
      return null;
  }
}

export function getGameWinnerTeamId(game: Game): string | null {
  const side = getGameWinnerSide(game);
  if (side === null) {
    return null;
  }
  return game[side === 'A' ? 'sideA' : 'sideB'].teamId ?? null;
}

/**
 * Whether a side should carry the champion trophy. The champion is only
 * highlighted on the final, either because it won that game or because the
 * server named it the event champion. Earlier games on the champion's path
 * must not show the trophy.
 */
export function championSide(
  game: Game,
  sideKey: 'sideA' | 'sideB',
  isFinal: boolean,
  championTeamId?: string | null,
): boolean {
  const side = game[sideKey];
  if (side.teamId == null) {
    return false;
  }
  const sideLetter = sideKey === 'sideA' ? 'A' : 'B';
  if (isFinal && getGameWinnerSide(game) === sideLetter) {
    return true;
  }
  return isFinal && championTeamId != null && side.teamId === championTeamId;
}

/**
 * The final is the highest-round game that is not the third-place playoff.
 * A third-place game's round is one past the final's, so it must be excluded
 * before comparing rounds.
 */
export function getFinalGame(games: Game[]): Game | null {
  const rounds = games.filter((game) => !isThirdPlaceGame(game));
  if (rounds.length === 0) {
    return null;
  }
  const lastRound = rounds.reduce((max, game) => Math.max(max, game.round), 0);
  return (
    rounds.filter((game) => game.round === lastRound).sort(bySeq)[0] ?? null
  );
}

function roundLabel(round: number, lastRound: number): string {
  if (round === lastRound) {
    return 'Final';
  }
  if (round === lastRound - 1) {
    return 'Semifinals';
  }
  return `Round ${round}`;
}

/**
 * Folds the flat bracket game list into left-to-right round columns. Games are
 * ordered by seq inside a round; the third-place game is pulled out into its
 * own trailing column so it does not distort the final round.
 */
export function buildBracketColumns(games: Game[]): BracketColumn[] {
  const ordered = [...games].sort(byRoundOrder);
  const thirdPlace = ordered.filter(isThirdPlaceGame);
  const roundGames = new Map<number, Game[]>();
  for (const game of ordered) {
    if (isThirdPlaceGame(game)) {
      continue;
    }
    const existing = roundGames.get(game.round);
    if (existing) {
      existing.push(game);
    } else {
      roundGames.set(game.round, [game]);
    }
  }

  const rounds = [...roundGames.keys()].sort((a, b) => a - b);
  const lastRound = rounds[rounds.length - 1] ?? 0;
  const columns: BracketColumn[] = rounds.map((round) => ({
    key: `round-${round}`,
    round,
    kind: 'round',
    label: roundLabel(round, lastRound),
    games: roundGames.get(round) ?? [],
  }));

  if (thirdPlace.length > 0) {
    columns.push({
      key: 'third-place',
      round: thirdPlace[0].round,
      kind: 'third-place',
      label: THIRD_PLACE_LABEL,
      games: thirdPlace,
    });
  }

  return columns;
}

/**
 * The resolved champion, preferring the server-determined champion and falling
 * back to the final's winner so the card stays useful while an event's champion
 * field catches up with the bracket.
 */
export function getBracketChampion(
  games: Game[],
  championTeamId?: string | null,
): BracketChampion | null {
  const final = getFinalGame(games);
  const teamId = championTeamId ?? (final ? getGameWinnerTeamId(final) : null);
  if (!teamId) {
    return null;
  }

  // The final is the authoritative place to read the name, but its sides can
  // still be TBD while the earlier game that produced the champion is filled
  // in. Search the whole bracket before giving up on a display name.
  const ordered = final
    ? [final, ...games.filter((game) => game !== final)]
    : games;
  for (const game of ordered) {
    for (const side of [game.sideA, game.sideB]) {
      if (side.teamId === teamId) {
        return { teamId, teamName: side.teamName ?? teamId };
      }
    }
  }

  return { teamId, teamName: teamId };
}

/**
 * Placement already arrives sorted by the server. Keep that order rather than
 * re-sorting in the browser so ties and shared placements stay intact.
 */
export function orderPlacement(
  placement: PlayoffPlacement[],
): PlayoffPlacement[] {
  return [...placement];
}
