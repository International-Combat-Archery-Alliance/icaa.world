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
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { useAllTeamsColorMap, type Event } from '@/hooks/useEvent';
import type { CircuitStanding } from '@/hooks/useCircuits';

// Temporary: the SDK has not regenerated `CircuitStanding.events` yet. Drop
// these once `bun run codegen` picks up the backend's per-event breakdown.
type StandingEvent = {
  eventId: string;
  placement?: number | null;
  points: number;
};

type StandingWithEvents = CircuitStanding & { events?: StandingEvent[] };

function standingEvents(row: CircuitStanding): StandingEvent[] {
  return (row as StandingWithEvents).events ?? [];
}

function pointsByEvent(row: CircuitStanding): Map<string, number> {
  return new Map(
    standingEvents(row).map((entry) => [entry.eventId, entry.points]),
  );
}

interface CircuitStandingsCardProps {
  standings: CircuitStanding[] | undefined;
  memberEvents?: Event[];
  isLoading: boolean;
  isError: boolean;
}

function CircuitStandingsCard({
  standings,
  memberEvents,
  isLoading,
  isError,
}: CircuitStandingsCardProps) {
  const rows = standings ?? [];
  const teamColors = useAllTeamsColorMap();
  const hasBreakdown =
    memberEvents !== undefined &&
    memberEvents.length > 0 &&
    rows.some((row) => standingEvents(row).length > 0);

  return (
    <Card className="self-start">
      <CardHeader>
        <CardTitle className="text-primary">Circuit Standings</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <p>Couldn&apos;t load standings</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No standings yet</p>
        ) : (
          <>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rank</TableHead>
                    <TableHead>Team</TableHead>
                    {hasBreakdown
                      ? memberEvents.map((event) => (
                          <TableHead
                            key={event.id}
                            className="max-w-40 truncate text-right"
                          >
                            {event.name}
                          </TableHead>
                        ))
                      : null}
                    <TableHead>Points</TableHead>
                    <TableHead>Best placement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => {
                    const points = pointsByEvent(row);

                    return (
                      <TableRow key={row.teamId}>
                        <TableCell>{index + 1}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <TeamInitialsBadge
                              name={row.teamName}
                              colors={teamColors.get(row.teamId)}
                            />
                            <span>{row.teamName}</span>
                          </div>
                        </TableCell>
                        {hasBreakdown
                          ? memberEvents.map((event) => (
                              <TableCell
                                key={event.id}
                                className="text-right tabular-nums"
                              >
                                {points.get(event.id) ?? '—'}
                              </TableCell>
                            ))
                          : null}
                        <TableCell>{row.points}</TableCell>
                        <TableCell>{row.bestPlacement ?? '—'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y md:hidden">
              {rows.map((row, index) => {
                const points = pointsByEvent(row);
                const scored = hasBreakdown
                  ? memberEvents.filter((event) => points.has(event.id))
                  : [];

                return (
                  <div
                    key={row.teamId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-muted-foreground w-5 shrink-0 text-right text-sm tabular-nums">
                        {index + 1}
                      </span>
                      <TeamInitialsBadge
                        name={row.teamName}
                        colors={teamColors.get(row.teamId)}
                        className="h-5 w-5 text-[9px]"
                      />
                      <div className="min-w-0">
                        <div className="truncate font-medium">
                          {row.teamName}
                        </div>
                        {scored.length > 0 ? (
                          <div className="text-muted-foreground mt-0.5 flex flex-wrap gap-x-2 text-xs">
                            {scored.map((event) => (
                              <span key={event.id}>
                                {event.name} · {points.get(event.id)}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-sm">
                      <div className="font-semibold tabular-nums">
                        {row.points} pts
                      </div>
                      <div className="text-muted-foreground text-xs">
                        Best {row.bestPlacement ?? '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { CircuitStandingsCard };
