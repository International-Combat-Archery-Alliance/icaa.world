import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { useTeamColorMap } from '@/hooks/useEvent';
import type { Event, Game } from '@/hooks/useEvent';

interface EventLiveUpcomingCardProps {
  eventId: string;
  eventStatus: Event['status'];
  games: Game[];
}

function sideLabel(game: Game, side: 'sideA' | 'sideB'): string {
  const entry = game[side];
  if (entry.isBye) {
    return 'BYE';
  }
  return entry.teamName ?? 'TBD';
}

function upcomingGames(games: Game[], eventStatus: Event['status']): Game[] {
  if (eventStatus !== 'QUALIFYING' && eventStatus !== 'PLAYOFFS') {
    return [];
  }

  return [...games]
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
    .slice(0, 3);
}

function EventLiveUpcomingCard({
  eventId,
  eventStatus,
  games,
}: EventLiveUpcomingCardProps) {
  const teamColors = useTeamColorMap(eventId);
  const liveGames = games.filter((game) => game.status === 'IN_PROGRESS');
  const nextGames = upcomingGames(games, eventStatus);

  if (liveGames.length === 0 && nextGames.length === 0) {
    return null;
  }

  const title =
    liveGames.length > 0
      ? nextGames.length > 0
        ? 'Live & upcoming'
        : 'Live now'
      : 'Upcoming';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          {liveGames.length > 0 ? (
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
            </span>
          ) : null}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {liveGames.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {liveGames.map((game) => (
              <div key={game.gameNo} className="rounded-lg border p-4">
                <div className="text-muted-foreground mb-3 flex items-center justify-between text-xs">
                  <span>
                    Round {game.round} · Game {game.gameNo}
                  </span>
                  <span className="font-semibold tracking-wide text-red-600 uppercase">
                    Live
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamInitialsBadge
                        name={sideLabel(game, 'sideA')}
                        colors={teamColors.get(game.sideA.teamId ?? '')}
                      />
                      <div className="truncate">
                        <span className="text-muted-foreground mr-2 text-xs font-medium uppercase">
                          Home
                        </span>
                        {sideLabel(game, 'sideA')}
                      </div>
                    </div>
                    <span className="text-2xl font-bold tabular-nums">
                      {game.scoreA ?? '–'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamInitialsBadge
                        name={sideLabel(game, 'sideB')}
                        colors={teamColors.get(game.sideB.teamId ?? '')}
                      />
                      <div className="truncate">
                        <span className="text-muted-foreground mr-2 text-xs font-medium uppercase">
                          Away
                        </span>
                        {sideLabel(game, 'sideB')}
                      </div>
                    </div>
                    <span className="text-2xl font-bold tabular-nums">
                      {game.scoreB ?? '–'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {nextGames.length > 0 ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold">Next up</h3>
            <div className="grid gap-2 md:grid-cols-3">
              {nextGames.map((game) => (
                <div key={game.gameNo} className="rounded-md border p-3">
                  <div className="text-muted-foreground mb-2 flex items-center justify-between text-xs">
                    <span>
                      Round {game.round} · Game {game.gameNo}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex min-w-0 items-center gap-2 text-sm">
                      <TeamInitialsBadge
                        name={sideLabel(game, 'sideA')}
                        colors={teamColors.get(game.sideA.teamId ?? '')}
                        className="h-5 w-5 text-[9px]"
                      />
                      <span
                        className="truncate"
                        title={sideLabel(game, 'sideA')}
                      >
                        {sideLabel(game, 'sideA')}
                      </span>
                    </div>
                    <div className="text-muted-foreground pl-7 text-[10px] font-medium uppercase">
                      vs
                    </div>
                    <div className="flex min-w-0 items-center gap-2 text-sm">
                      <TeamInitialsBadge
                        name={sideLabel(game, 'sideB')}
                        colors={teamColors.get(game.sideB.teamId ?? '')}
                        className="h-5 w-5 text-[9px]"
                      />
                      <span
                        className="truncate"
                        title={sideLabel(game, 'sideB')}
                      >
                        {sideLabel(game, 'sideB')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export { EventLiveUpcomingCard };
