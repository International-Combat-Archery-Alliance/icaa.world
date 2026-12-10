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

export function roundLabel(group: GameRoundGroup): string {
  return group.phase === 'PLAYOFF'
    ? `Playoff · Round ${group.round}`
    : `Round ${group.round}`;
}
