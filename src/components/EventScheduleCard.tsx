import { Fragment } from 'react';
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
  useGetGames,
  useTeamColorMap,
  liveRevalidateInterval,
} from '@/hooks/useEvent';
import type { Event, Game } from '@/hooks/useEvent';
import { groupGamesByRound, roundLabel } from '@/lib/gameSchedule';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';

interface EventScheduleCardProps {
  eventId: string;
  eventStatus: Event['status'];
}

function sideLabel(game: Game, side: 'sideA' | 'sideB'): string {
  const entry = game[side];
  if (entry.isBye) {
    return 'BYE';
  }
  return entry.teamName ?? 'TBD';
}

function scoreLabel(game: Game): string {
  if (game.scoreA == null && game.scoreB == null) {
    return '–';
  }
  return `${game.scoreA ?? '–'} – ${game.scoreB ?? '–'}`;
}

function EventScheduleCard({ eventId, eventStatus }: EventScheduleCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const { data, isLoading, isError } = useGetGames(eventId, revalidate);
  const teamColors = useTeamColorMap();

  const games = data?.games ?? [];
  const rounds = groupGamesByRound(games);
  const hasSchedule = games.length > 0;
  const liveCount = games.filter(
    (game) => game.status === 'IN_PROGRESS',
  ).length;
  const upcomingGames =
    eventStatus === 'IN_PROGRESS'
      ? [...games]
          .filter((game) => game.status === 'SCHEDULED')
          .sort((a, b) => {
            const aStart = a.startTime ? new Date(a.startTime).getTime() : null;
            const bStart = b.startTime ? new Date(b.startTime).getTime() : null;
            if (aStart !== null && bStart !== null && aStart !== bStart) {
              return aStart - bStart;
            }
            if (aStart !== null && bStart === null) return -1;
            if (aStart === null && bStart !== null) return 1;
            return a.round - b.round || a.seq - b.seq;
          })
          .slice(0, 3)
      : [];

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          Schedule
          {liveCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-red-600 uppercase">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
              </span>
              Live
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent className="max-h-[50vh] overflow-y-auto lg:max-h-none lg:overflow-y-visible">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <p>Couldn&apos;t load schedule</p>
        ) : !hasSchedule ? (
          <p>No schedule yet</p>
        ) : (
          <>
            {upcomingGames.length > 0 ? (
              <div className="bg-muted/30 mb-4 rounded-md border p-3">
                <p className="mb-2 text-sm font-medium">Next up</p>
                <ul className="space-y-1 text-sm">
                  {upcomingGames.map((game) => (
                    <li
                      key={game.gameNo}
                      className="flex items-center justify-between gap-3"
                    >
                      <span className="truncate">
                        {sideLabel(game, 'sideA')} vs {sideLabel(game, 'sideB')}
                      </span>
                      <span className="text-muted-foreground whitespace-nowrap">
                        Round {game.round} · Game {game.gameNo}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Table className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12 text-center">Game</TableHead>
                  <TableHead className="text-center">Home</TableHead>
                  <TableHead className="w-20 text-center">Score</TableHead>
                  <TableHead className="text-center">Away</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rounds.map((group) => (
                  <Fragment key={group.key}>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableCell
                        colSpan={4}
                        className="text-muted-foreground py-2 text-xs font-semibold tracking-wide uppercase"
                      >
                        {roundLabel(group)}
                      </TableCell>
                    </TableRow>
                    {group.games.map((game) => (
                      <TableRow key={game.gameNo}>
                        <TableCell className="text-center">
                          <span className="inline-flex items-center gap-1">
                            {game.gameNo}
                            {game.status === 'IN_PROGRESS' ? (
                              <span
                                className="relative flex h-2 w-2"
                                title="Live"
                              >
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                                <span className="sr-only">Live</span>
                              </span>
                            ) : null}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <TeamInitialsBadge
                              name={sideLabel(game, 'sideA')}
                              colors={teamColors.get(game.sideA.teamId ?? '')}
                            />
                            <span
                              className="truncate"
                              title={sideLabel(game, 'sideA')}
                            >
                              {sideLabel(game, 'sideA')}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center whitespace-nowrap">
                          {scoreLabel(game)}
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <TeamInitialsBadge
                              name={sideLabel(game, 'sideB')}
                              colors={teamColors.get(game.sideB.teamId ?? '')}
                            />
                            <span
                              className="truncate"
                              title={sideLabel(game, 'sideB')}
                            >
                              {sideLabel(game, 'sideB')}
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { EventScheduleCard };
