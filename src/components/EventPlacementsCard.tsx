import { Trophy } from 'lucide-react';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  liveRevalidateInterval,
  useGetBracket,
  useTeamColorMap,
} from '@/hooks/useEvent';
import type { Event } from '@/hooks/useEvent';
import { useGetCircuit } from '@/hooks/useCircuits';
import type { CircuitPoints } from '@/hooks/useCircuits';
import { cn } from '@/lib/utils';

interface EventPlacementsCardProps {
  eventId: string;
  eventStatus: Event['status'];
  circuitId?: string | null;
  circuitPointsOverride?: CircuitPoints;
}

const MEDAL_TEXT: Record<number, string> = {
  1: 'text-amber-600 dark:text-amber-400',
  2: 'text-slate-500 dark:text-slate-300',
  3: 'text-amber-800 dark:text-amber-600',
};

const RANK_BADGE: Record<number, string> = {
  1: 'bg-amber-100 text-amber-900 ring-amber-300 dark:bg-amber-400/20 dark:text-amber-200 dark:ring-amber-400/40',
  2: 'bg-slate-100 text-slate-700 ring-slate-300 dark:bg-slate-300/20 dark:text-slate-200 dark:ring-slate-300/40',
  3: 'bg-amber-900/10 text-amber-800 ring-amber-800/30 dark:bg-amber-700/30 dark:text-amber-300 dark:ring-amber-600/50',
};

const DEFAULT_RANK_BADGE = 'bg-muted text-muted-foreground ring-border';

function placementPoints(
  placement: number | undefined,
  override: CircuitPoints | undefined,
  defaults: CircuitPoints | undefined,
): number {
  // An event override replaces the circuit default; unlisted placements score 0.
  return placement == null
    ? 0
    : ((override ?? defaults)?.[String(placement)] ?? 0);
}

function EventPlacementsCard({
  eventId,
  eventStatus,
  circuitId,
  circuitPointsOverride,
}: EventPlacementsCardProps) {
  const { data, isLoading, isError } = useGetBracket(
    eventId,
    liveRevalidateInterval(eventStatus),
  );
  const teamColors = useTeamColorMap(eventId);
  const showCircuitPoints = circuitId != null;
  const { data: circuitData } = useGetCircuit(
    showCircuitPoints ? (circuitId ?? undefined) : undefined,
  );

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary flex items-center gap-2">
            <Trophy
              aria-hidden="true"
              className="size-4 shrink-0 text-amber-500"
            />
            Final Results
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  const placement = data?.placement ?? [];
  if (!isError && placement.length === 0) {
    return null;
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary flex items-center gap-2">
            <Trophy
              aria-hidden="true"
              className="size-4 shrink-0 text-amber-500"
            />
            Final Results
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Final results could not be loaded
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          <Trophy
            aria-hidden="true"
            className="size-4 shrink-0 text-amber-500"
          />
          Final Results
        </CardTitle>
      </CardHeader>
      <CardContent>
        {showCircuitPoints ? (
          <div className="text-muted-foreground mb-1 flex items-center justify-between gap-3 text-xs font-semibold tracking-wide uppercase">
            <span>Team</span>
            <span>Circuit Points</span>
          </div>
        ) : null}
        <ol className="divide-y">
          {placement.map((row) => (
            <li
              key={row.teamId}
              className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
            >
              <span
                className={cn(
                  'inline-grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums ring-1',
                  RANK_BADGE[row.placement] ?? DEFAULT_RANK_BADGE,
                )}
              >
                {row.placement}
              </span>
              <TeamInitialsBadge
                name={row.teamName ?? 'TBD'}
                colors={teamColors.get(row.teamId)}
                className="h-7 w-7 text-[11px]"
              />
              <span
                className={cn(
                  'min-w-0 truncate text-sm font-semibold sm:text-base',
                  MEDAL_TEXT[row.placement],
                )}
              >
                {row.teamName ?? 'TBD'}
              </span>
              {showCircuitPoints ? (
                <span className="ml-auto shrink-0 text-sm tabular-nums">
                  <span className="font-semibold">
                    {placementPoints(
                      row.placement,
                      circuitPointsOverride,
                      circuitData?.circuit.defaultPoints,
                    )}
                  </span>{' '}
                  <span className="text-muted-foreground text-xs">pts</span>
                </span>
              ) : null}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export { EventPlacementsCard };
