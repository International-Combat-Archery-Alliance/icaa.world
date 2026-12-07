import { Fragment, useMemo } from 'react';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
  liveRevalidateInterval,
  useGetEventTeams,
  useGetGames,
  useTeamColorMap,
} from '@/hooks/useEvent';
import { useMyTeam } from '@/hooks/useMyTeam';
import type { Event, Game } from '@/hooks/useEvent';
import { groupGamesByRound, roundLabel } from '@/lib/gameSchedule';
import { summarizeMatchFormats } from '@/lib/matchFormat';
import {
  gamesOutForTeam,
  gamesOutLabel,
  isGameForTeam,
} from '@/lib/mySchedule';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';

const ALL_TEAMS = 'all';

interface EventScheduleCardProps {
  eventId: string;
  eventStatus: Event['status'];
  hasProjectedPlayoffs?: boolean;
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

function EventScheduleCard({
  eventId,
  eventStatus,
  hasProjectedPlayoffs = false,
}: EventScheduleCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const { data, isLoading, isError } = useGetGames(eventId, revalidate);
  const { data: teamsData, isLoading: teamsLoading } =
    useGetEventTeams(eventId);
  const teamColors = useTeamColorMap(eventId);
  const [selectedTeamId, setSelectedTeamId] = useMyTeam();

  const teams = useMemo(
    () =>
      (teamsData?.teams ?? [])
        .filter(
          ({ participation }) =>
            participation.status !== 'WITHDRAWN' &&
            participation.status !== 'DNS',
        )
        .map(({ team }) => team)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [teamsData],
  );
  const teamId = teams.some((team) => team.id === selectedTeamId)
    ? selectedTeamId
    : undefined;
  const selectedTeam = teams.find((team) => team.id === teamId);

  const allGames = data?.games ?? [];
  // The bracket card owns playoff games. Keep the unfiltered public schedule
  // focused on the round-robin/qualifying phase, but fall back to every game
  // when an event has no qualifying games at all. A team filter deliberately
  // includes playoffs so a player sees their whole schedule in one place.
  const qualifyingGames = allGames.filter((game) => game.phase !== 'PLAYOFF');
  const games = teamId
    ? allGames.filter((game) => isGameForTeam(game, teamId))
    : qualifyingGames.length > 0
      ? qualifyingGames
      : allGames;
  const gamesOutByGameNo = new Map(
    (teamId ? gamesOutForTeam(allGames, teamId) : []).map(
      ({ game, gamesOut }) => [game.gameNo, gamesOut],
    ),
  );
  const hasPlayoffs =
    hasProjectedPlayoffs || allGames.some((game) => game.phase === 'PLAYOFF');
  const rounds = groupGamesByRound(games);
  const hasSchedule = games.length > 0;
  const scheduleTitle = selectedTeam
    ? 'My schedule'
    : hasPlayoffs
      ? 'Qualifying Schedule'
      : 'Schedule';
  const scheduleFormatSummary = summarizeMatchFormats(games);
  const liveCount = games.filter(
    (game) => game.status === 'IN_PROGRESS',
  ).length;
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          {scheduleTitle}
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
        <CardAction>
          <Select
            value={teamId ?? ALL_TEAMS}
            onValueChange={(value) =>
              setSelectedTeamId(value === ALL_TEAMS ? undefined : value)
            }
            disabled={teamsLoading}
          >
            <SelectTrigger
              className="w-[10.5rem] bg-white sm:w-[13rem]"
              aria-label="Filter schedule by team"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_TEAMS}>All teams</SelectItem>
              {teams.map((team) => (
                <SelectItem key={team.id} value={team.id}>
                  {team.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
        {scheduleFormatSummary ? (
          <CardDescription>
            Match format: {scheduleFormatSummary}
          </CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="max-h-[50vh] overflow-y-auto overscroll-contain lg:max-h-[70vh]">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : isError ? (
          <p>Couldn&apos;t load schedule</p>
        ) : !hasSchedule ? (
          <p>
            {selectedTeam
              ? `No games scheduled for ${selectedTeam.name} yet.`
              : 'No schedule yet'}
          </p>
        ) : (
          <>
            <div className="hidden md:block">
              <Table className="table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20 text-center">Game</TableHead>
                    <TableHead className="text-center">Home</TableHead>
                    <TableHead className="w-20 text-center">Score</TableHead>
                    <TableHead className="text-center">Away</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rounds.map((group) => {
                    const formatSummary = summarizeMatchFormats(group.games);
                    return (
                      <Fragment key={group.key}>
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                          <TableCell
                            colSpan={4}
                            className="text-muted-foreground py-2 text-xs font-semibold tracking-wide uppercase"
                          >
                            {roundLabel(group, allGames)}
                            {scheduleFormatSummary === 'Mixed match formats' &&
                            formatSummary
                              ? ` · ${formatSummary}`
                              : ''}
                          </TableCell>
                        </TableRow>
                        {group.games.map((game) => {
                          const gamesOut = gamesOutByGameNo.get(game.gameNo);
                          const outLabel =
                            teamId && gamesOut
                              ? gamesOutLabel(game, gamesOut)
                              : null;
                          return (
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
                                {outLabel ? (
                                  <span className="text-primary block text-[10px] font-medium">
                                    {outLabel}
                                  </span>
                                ) : null}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center justify-end gap-2">
                                  <span
                                    className="min-w-0 truncate text-right"
                                    title={sideLabel(game, 'sideA')}
                                  >
                                    {sideLabel(game, 'sideA')}
                                  </span>
                                  <TeamInitialsBadge
                                    name={sideLabel(game, 'sideA')}
                                    colors={teamColors.get(
                                      game.sideA.teamId ?? '',
                                    )}
                                  />
                                </div>
                              </TableCell>
                              <TableCell className="text-center whitespace-nowrap">
                                {scoreLabel(game)}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center justify-start gap-2">
                                  <TeamInitialsBadge
                                    name={sideLabel(game, 'sideB')}
                                    colors={teamColors.get(
                                      game.sideB.teamId ?? '',
                                    )}
                                  />
                                  <span
                                    className="min-w-0 truncate"
                                    title={sideLabel(game, 'sideB')}
                                  >
                                    {sideLabel(game, 'sideB')}
                                  </span>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-5 md:hidden">
              {rounds.map((group) => {
                const formatSummary = summarizeMatchFormats(group.games);
                return (
                  <section key={group.key}>
                    <h3 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
                      {roundLabel(group, allGames)}
                      {scheduleFormatSummary === 'Mixed match formats' &&
                      formatSummary
                        ? ` · ${formatSummary}`
                        : ''}
                    </h3>
                    <div className="divide-y">
                      {group.games.map((game) => {
                        const gamesOut = gamesOutByGameNo.get(game.gameNo);
                        const outLabel =
                          teamId && gamesOut
                            ? gamesOutLabel(game, gamesOut)
                            : null;
                        return (
                          <div key={game.gameNo} className="py-3">
                            <div className="text-muted-foreground mb-2 flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1">
                                Game {game.gameNo}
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
                                {outLabel ? (
                                  <span className="text-primary ml-1 font-medium">
                                    · {outLabel}
                                  </span>
                                ) : null}
                              </span>
                              <span>
                                {game.status === 'BYE'
                                  ? 'Bye'
                                  : game.status === 'FORFEIT'
                                    ? 'Forfeit'
                                    : game.status === 'CANCELLED'
                                      ? 'Cancelled'
                                      : ''}
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="text-muted-foreground w-8 shrink-0 text-[10px] font-medium uppercase">
                                    Home
                                  </span>
                                  <TeamInitialsBadge
                                    name={sideLabel(game, 'sideA')}
                                    colors={teamColors.get(
                                      game.sideA.teamId ?? '',
                                    )}
                                    className="h-5 w-5 text-[9px]"
                                  />
                                  <span
                                    className="min-w-0 truncate text-sm"
                                    title={sideLabel(game, 'sideA')}
                                  >
                                    {sideLabel(game, 'sideA')}
                                  </span>
                                </div>
                                <span className="text-lg font-semibold tabular-nums">
                                  {game.scoreA ?? '–'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="text-muted-foreground w-8 shrink-0 text-[10px] font-medium uppercase">
                                    Away
                                  </span>
                                  <TeamInitialsBadge
                                    name={sideLabel(game, 'sideB')}
                                    colors={teamColors.get(
                                      game.sideB.teamId ?? '',
                                    )}
                                    className="h-5 w-5 text-[9px]"
                                  />
                                  <span
                                    className="min-w-0 truncate text-sm"
                                    title={sideLabel(game, 'sideB')}
                                  >
                                    {sideLabel(game, 'sideB')}
                                  </span>
                                </div>
                                <span className="text-lg font-semibold tabular-nums">
                                  {game.scoreB ?? '–'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export { EventScheduleCard };
