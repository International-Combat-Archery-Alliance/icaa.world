import type { MatchFormat } from '@/api/events';

interface GameWithMatchFormat {
  matchFormat?: MatchFormat | null;
}

/**
 * A compact, human-readable label for a game's match format. The structured
 * fields cover the common case; a notes-only format still gets a label so the
 * bracket does not silently hide it.
 */
export function matchFormatLabel(format?: MatchFormat | null): string | null {
  if (!format) return null;
  const parts: string[] = [];
  if (format.targetScore != null) {
    parts.push(`First to ${format.targetScore}`);
  }
  if (format.timeLimitSeconds != null) {
    const minutes = format.timeLimitSeconds / 60;
    parts.push(
      `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min limit`,
    );
  }
  if (parts.length > 0) {
    return parts.join(' · ');
  }
  return format.notes ? 'Custom match rules' : null;
}

export function matchFormatTitle(
  format?: MatchFormat | null,
): string | undefined {
  return format?.notes ?? undefined;
}

/**
 * Summarizes a round's format when every game agrees. Mixed formats return a
 * generic label so the round header never lies about the games below it.
 */
export function summarizeMatchFormats(
  games: GameWithMatchFormat[],
): string | null {
  const labels = new Set<string>();
  for (const game of games) {
    const label = matchFormatLabel(game.matchFormat);
    if (label) {
      labels.add(label);
    }
  }
  if (labels.size === 1) {
    return labels.values().next().value ?? null;
  }
  if (labels.size > 1) {
    return 'Mixed match formats';
  }
  return null;
}
