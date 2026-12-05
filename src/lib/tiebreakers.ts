import type { Tiebreaker } from '@/api/events';

export const DEFAULT_TIEBREAKERS: Tiebreaker[] = ['NET', 'WINS', 'PF', 'NAME'];

export const TIEBREAKER_OPTIONS: Tiebreaker[] = [
  'NET',
  'WINS',
  'DRAWS',
  'PF',
  'NAME',
];

export const TIEBREAKER_LABELS: Record<Tiebreaker, string> = {
  NET: 'Net Points',
  WINS: 'Wins',
  DRAWS: 'Draws',
  PF: 'Points For',
  NAME: 'Team Name',
};

export function resolveTiebreakers(
  order: Tiebreaker[] | undefined,
): Tiebreaker[] {
  return order && order.length > 0 ? order : DEFAULT_TIEBREAKERS;
}

export function formatTiebreakers(order: Tiebreaker[] | undefined): string {
  return resolveTiebreakers(order)
    .map((tiebreaker) => TIEBREAKER_LABELS[tiebreaker])
    .join(' → ');
}
