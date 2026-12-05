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
import { useGetStandings, liveRevalidateInterval } from '@/hooks/useEvent';
import type { Event } from '@/hooks/useEvent';

type Tiebreaker = NonNullable<Event['tiebreakers']>[number];

const DEFAULT_TIEBREAKERS: Tiebreaker[] = ['NET', 'WINS', 'PF', 'NAME'];

const TIEBREAKER_LABELS: Record<Tiebreaker, string> = {
  NET: 'Net Points',
  WINS: 'Wins',
  DRAWS: 'Draws',
  PF: 'Points For',
  NAME: 'Team Name',
};

interface EventStandingsCardProps {
  eventId: string;
  eventStatus: Event['status'];
  hasSchedule: boolean | undefined;
  tiebreakers: Event['tiebreakers'];
}

function EventStandingsCard({
  eventId,
  eventStatus,
  hasSchedule,
  tiebreakers,
}: EventStandingsCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const { data, isLoading, isError } = useGetStandings(eventId, revalidate);
  const tiebreakOrder =
    tiebreakers && tiebreakers.length > 0 ? tiebreakers : DEFAULT_TIEBREAKERS;

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-primary">Standings</CardTitle>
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
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Record</TableHead>
                  <TableHead>Net Points</TableHead>
                  <TableHead>Points For</TableHead>
                  <TableHead>Points Against</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.standings ?? []).map((row) => (
                  <TableRow key={row.teamId}>
                    <TableCell>{row.dns ? '–' : row.qualifyingRank}</TableCell>
                    <TableCell>{row.teamName}</TableCell>
                    <TableCell>
                      {row.wins}-{row.losses}
                    </TableCell>
                    <TableCell>{row.net}</TableCell>
                    <TableCell>{row.pf}</TableCell>
                    <TableCell>{row.pa}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="text-muted-foreground mt-3 text-xs">
              Tiebreakers (in order):{' '}
              {tiebreakOrder
                .map((tiebreaker) => TIEBREAKER_LABELS[tiebreaker])
                .join(' → ')}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { EventStandingsCard };
