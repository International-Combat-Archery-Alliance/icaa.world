import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useGetStandings,
  useTeamColorMap,
  liveRevalidateInterval,
} from '@/hooks/useEvent';
import type { Event, Standing } from '@/hooks/useEvent';
import { resolveTiebreakers, TIEBREAKER_LABELS } from '@/lib/tiebreakers';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { useGetCircuit } from '@/hooks/useCircuits';
import type { CircuitPoints } from '@/hooks/useCircuits';
import { cn } from '@/lib/utils';

function TiebreakerTrail({ order }: { order: Event['tiebreakers'] }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {resolveTiebreakers(order).map((tiebreaker, index) => (
        <Fragment key={tiebreaker}>
          {index > 0 ? (
            <ArrowRight
              aria-hidden="true"
              className="size-3 shrink-0 opacity-70"
            />
          ) : null}
          <span>{TIEBREAKER_LABELS[tiebreaker]}</span>
        </Fragment>
      ))}
    </span>
  );
}

function recordLabel(row: Standing): string {
  return row.draws > 0
    ? `${row.wins}-${row.draws}-${row.losses}`
    : `${row.wins}-${row.losses}`;
}

function rankLabel(row: Standing, finalized: boolean): string | number {
  if (row.dns) {
    return '–';
  }
  if (finalized && row.placement != null) {
    return row.placement;
  }
  return row.qualifyingRank;
}

interface EventStandingsCardProps {
  eventId: string;
  eventStatus: Event['status'];
  hasSchedule: boolean | undefined;
  tiebreakers: Event['tiebreakers'];
  circuitId?: string | null;
  circuitPointsOverride?: CircuitPoints;
}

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

function EventStandingsCard({
  eventId,
  eventStatus,
  hasSchedule,
  tiebreakers,
  circuitId,
  circuitPointsOverride,
}: EventStandingsCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const { data, isLoading, isError } = useGetStandings(eventId, revalidate);
  const teamColors = useTeamColorMap(eventId);
  const finalized = eventStatus === 'FINALIZED';
  const showCircuitPoints = finalized && circuitId != null;
  const { data: circuitData } = useGetCircuit(
    showCircuitPoints ? (circuitId ?? undefined) : undefined,
  );

  return (
    <Card className="self-start">
      <CardHeader>
        <CardTitle className="text-primary">
          {finalized ? 'Final Standings' : 'Qualifying Standings'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading || hasSchedule === undefined ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <p>Couldn&apos;t load standings</p>
        ) : !hasSchedule ? (
          <p>No schedule yet</p>
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{finalized ? 'Placement' : 'Rank'}</TableHead>
                    <TableHead>Team</TableHead>
                    <TableHead>Record</TableHead>
                    <TableHead>Net Points</TableHead>
                    <TableHead>Points For</TableHead>
                    <TableHead>Points Against</TableHead>
                    {showCircuitPoints ? (
                      <TableHead>Circuit Points</TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.standings ?? []).map((row) => (
                    <TableRow key={row.teamId}>
                      <TableCell>{rankLabel(row, finalized)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <TeamInitialsBadge
                            name={row.teamName}
                            colors={teamColors.get(row.teamId)}
                          />
                          <span>{row.teamName}</span>
                        </div>
                      </TableCell>
                      <TableCell>{recordLabel(row)}</TableCell>
                      <TableCell>{row.net}</TableCell>
                      <TableCell>{row.pf}</TableCell>
                      <TableCell>{row.pa}</TableCell>
                      {showCircuitPoints ? (
                        <TableCell className="font-semibold tabular-nums">
                          {placementPoints(
                            row.placement,
                            circuitPointsOverride,
                            circuitData?.circuit.defaultPoints,
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y md:hidden">
              {(data?.standings ?? []).map((row) => (
                <div key={row.teamId} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-muted-foreground w-5 shrink-0 text-right text-sm tabular-nums">
                        {rankLabel(row, finalized)}
                      </span>
                      <TeamInitialsBadge
                        name={row.teamName}
                        colors={teamColors.get(row.teamId)}
                        className="h-5 w-5 text-[9px]"
                      />
                      <span className="min-w-0 truncate font-medium">
                        {row.teamName}
                      </span>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {recordLabel(row)}
                    </span>
                  </div>
                  <div
                    className={cn(
                      'text-muted-foreground mt-1.5 grid gap-2 pl-7 text-xs',
                      showCircuitPoints ? 'grid-cols-2' : 'grid-cols-3',
                    )}
                  >
                    <span>
                      Net{' '}
                      <span className="text-foreground font-medium tabular-nums">
                        {row.net}
                      </span>
                    </span>
                    <span>
                      PF{' '}
                      <span className="text-foreground font-medium tabular-nums">
                        {row.pf}
                      </span>
                    </span>
                    <span>
                      PA{' '}
                      <span className="text-foreground font-medium tabular-nums">
                        {row.pa}
                      </span>
                    </span>
                    {showCircuitPoints ? (
                      <span>
                        Circuit pts{' '}
                        <span className="text-foreground font-medium tabular-nums">
                          {placementPoints(
                            row.placement,
                            circuitPointsOverride,
                            circuitData?.circuit.defaultPoints,
                          )}
                        </span>
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {finalized ? null : (
              <p className="text-muted-foreground mt-3 flex flex-wrap items-center gap-1 text-xs">
                <span>Tiebreakers (in order):</span>
                <TiebreakerTrail order={tiebreakers} />
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { EventStandingsCard };
