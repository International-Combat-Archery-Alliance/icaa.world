import type { Game } from '@/api/events';

export interface TeamGameDistance {
  game: Game;
  /**
   * Number of games between the event's current game and this one. A game
   * immediately after the current one is 1 game out; the current game itself
   * is 0.
   */
  gamesOut: number;
}

const UPCOMING_STATUSES: ReadonlySet<Game['status']> = new Set([
  'IN_PROGRESS',
  'SCHEDULED',
]);

const RESOLVED_STATUSES: ReadonlySet<Game['status']> = new Set([
  'COMPLETED',
  'FORFEIT',
  'DOUBLE_FORFEIT',
]);

function isTeamGame(game: Game, teamId: string): boolean {
  return game.sideA.teamId === teamId || game.sideB.teamId === teamId;
}

function phaseRank(phase: Game['phase']): number {
  return phase === 'PLAYOFF' ? 1 : 0;
}

function compareGameOrder(a: Game, b: Game): number {
  return (
    phaseRank(a.phase) - phaseRank(b.phase) ||
    a.round - b.round ||
    a.seq - b.seq ||
    a.gameNo - b.gameNo
  );
}

/**
 * Field order for distance counting. Byes and cancelled games never occupy
 * the field, so they do not make the next game "further out".
 */
function orderedGames(games: Game[]): Game[] {
  return games
    .filter((game) => game.status !== 'BYE' && game.status !== 'CANCELLED')
    .sort(compareGameOrder);
}

/**
 * The game the field is currently on. Prefer a live game, then the most recent
 * result, then the first scheduled game before the event gets underway.
 */
function currentGameIndex(ordered: Game[]): number {
  for (let index = ordered.length - 1; index >= 0; index--) {
    if (ordered[index].status === 'IN_PROGRESS') {
      return index;
    }
  }
  for (let index = ordered.length - 1; index >= 0; index--) {
    if (RESOLVED_STATUSES.has(ordered[index].status)) {
      return index;
    }
  }
  return ordered.findIndex((game) => game.status === 'SCHEDULED');
}

/**
 * Games a team still has to play, with their distance from the game currently
 * on the field. The current game is 0 games out, the next field game is 1, and
 * so on. Byes and cancelled games are skipped.
 */
export function gamesOutForTeam(
  games: Game[],
  teamId: string,
): TeamGameDistance[] {
  const ordered = orderedGames(games);
  const currentIndex = currentGameIndex(ordered);
  if (currentIndex === -1) {
    return [];
  }

  return ordered
    .map((game, index) => ({ game, gamesOut: index - currentIndex }))
    .filter(
      ({ game, gamesOut }) =>
        gamesOut >= 0 &&
        UPCOMING_STATUSES.has(game.status) &&
        isTeamGame(game, teamId),
    );
}

/**
 * Human-readable distance to a team's upcoming game. Live games already have
 * their own indicator, so they do not get a games-out label.
 */
export function gamesOutLabel(game: Game, gamesOut: number): string | null {
  if (game.status === 'IN_PROGRESS') {
    return null;
  }
  if (gamesOut === 0) {
    return 'Next game';
  }
  return gamesOut === 1 ? '1 game out' : `${gamesOut} games out`;
}

export function isGameForTeam(game: Game, teamId: string): boolean {
  return isTeamGame(game, teamId);
}
