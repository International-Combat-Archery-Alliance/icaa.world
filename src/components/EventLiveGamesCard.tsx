import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { useTeamColorMap } from '@/hooks/useEvent';
import type { Game } from '@/hooks/useEvent';

interface EventLiveGamesCardProps {
  eventId: string;
  games: Game[];
}

function sideLabel(game: Game, side: 'sideA' | 'sideB'): string {
  const entry = game[side];
  if (entry.isBye) {
    return 'BYE';
  }
  return entry.teamName ?? 'TBD';
}

function EventLiveGamesCard({ eventId, games }: EventLiveGamesCardProps) {
  const teamColors = useTeamColorMap(eventId);
  const liveGames = games.filter((game) => game.status === 'IN_PROGRESS');
  if (liveGames.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-primary flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
          </span>
          Live now
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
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
      </CardContent>
    </Card>
  );
}

export { EventLiveGamesCard };
