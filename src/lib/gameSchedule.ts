import type { Game } from '@/api/events';

export interface GameRoundGroup {
  key: string;
  phase: Game['phase'];
  round: number;
  games: Game[];
}

export function groupGamesByRound(games: Game[]): GameRoundGroup[] {
  const groups = new Map<string, GameRoundGroup>();
  for (const game of games) {
    const key = `${game.phase}-${game.round}`;
    const existing = groups.get(key);
    if (existing) {
      existing.games.push(game);
    } else {
      groups.set(key, {
        key,
        phase: game.phase,
        round: game.round,
        games: [game],
      });
    }
  }
  return [...groups.values()];
}

export function roundLabel(
  group: GameRoundGroup,
  allGames: Game[] = group.games,
): string {
  if (group.phase !== 'PLAYOFF') {
    return `Round ${group.round}`;
  }
  if (group.games.every(isThirdPlaceGame)) {
    return '3rd place game';
  }
  const playoffRounds = [
    ...new Set(
      allGames
        .filter((game) => game.phase === 'PLAYOFF' && !isThirdPlaceGame(game))
        .map((game) => game.round),
    ),
  ].sort((a, b) => a - b);
  const lastRound = playoffRounds[playoffRounds.length - 1] ?? group.round;
  if (group.round === lastRound) {
    return 'Final';
  }
  if (group.round === lastRound - 1) {
    return 'Semifinals';
  }
  return `Round ${group.round}`;
}

function isThirdPlaceGame(game: Game): boolean {
  return game.prevAOutcome === 'LOSER' && game.prevBOutcome === 'LOSER';
}
