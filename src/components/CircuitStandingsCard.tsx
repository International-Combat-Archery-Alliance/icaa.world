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
import { useAllTeamsColorMap } from '@/hooks/useEvent';
import type { CircuitStanding } from '@/hooks/useCircuits';

interface CircuitStandingsCardProps {
  standings: CircuitStanding[] | undefined;
  isLoading: boolean;
  isError: boolean;
}

function CircuitStandingsCard({
  standings,
  isLoading,
  isError,
}: CircuitStandingsCardProps) {
  const rows = standings ?? [];
  const teamColors = useAllTeamsColorMap();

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
                    <TableHead>Points</TableHead>
                    <TableHead>Best placement</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row, index) => (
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
                      <TableCell>{row.points}</TableCell>
                      <TableCell>{row.bestPlacement ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y md:hidden">
              {rows.map((row, index) => (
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
                    <span className="min-w-0 truncate font-medium">
                      {row.teamName}
                    </span>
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
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { CircuitStandingsCard };
