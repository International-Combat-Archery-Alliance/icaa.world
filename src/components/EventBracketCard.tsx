import { Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { liveRevalidateInterval, useGetBracket } from '@/hooks/useEvent';
import type { Event, Game } from '@/hooks/useEvent';
import type { PlayoffPlacement } from '@/api/events';
import {
  buildBracketColumns,
  championSide,
  getBracketChampion,
  getFinalGame,
  getGameWinnerSide,
  isByeGame,
  orderPlacement,
  sideLabel,
} from '@/lib/bracket';
import { cn } from '@/lib/utils';

interface EventBracketCardProps {
  eventId: string;
  eventStatus: Event['status'];
}

const MEDAL_TEXT: Record<number, string> = {
  1: 'text-amber-600 dark:text-amber-400',
  2: 'text-slate-500 dark:text-slate-300',
  3: 'text-amber-800 dark:text-amber-600',
};

const MEDAL_DOT: Record<number, string> = {
  1: 'bg-amber-400',
  2: 'bg-slate-300 dark:bg-slate-500',
  3: 'bg-amber-700',
};

function GameCell({
  game,
  isFinal,
  championTeamId,
}: {
  game: Game;
  isFinal: boolean;
  championTeamId?: string | null;
}) {
  const winnerSide = getGameWinnerSide(game);
  const emphasisSide =
    game.status === 'COMPLETED' || game.status === 'FORFEIT'
      ? winnerSide
      : null;
  const bye = isByeGame(game);
  const live = game.status === 'IN_PROGRESS';

  return (
    <div className="bg-card rounded-lg border p-3 shadow-sm">
      <div className="text-muted-foreground mb-2 flex items-center justify-between gap-2 text-xs">
        <span>Game {game.gameNo}</span>
        {live ? (
          <span className="inline-flex items-center gap-1 font-semibold tracking-wide text-red-600 uppercase">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
            </span>
            Live
          </span>
        ) : game.status === 'FORFEIT' ? (
          <Badge variant="outline">Forfeit</Badge>
        ) : game.status === 'DOUBLE_FORFEIT' ? (
          <Badge variant="destructive">Double forfeit</Badge>
        ) : game.status === 'CANCELLED' ? (
          <Badge variant="outline">Cancelled</Badge>
        ) : null}
      </div>
      <div className="space-y-1.5">
        {(['sideA', 'sideB'] as const).map((key) => {
          const side = game[key];
          const isWinner = emphasisSide === (key === 'sideA' ? 'A' : 'B');
          const isChampionSide = championSide(
            game,
            key,
            isFinal,
            championTeamId,
          );
          return (
            <div
              key={key}
              className={cn(
                'flex items-center justify-between gap-3 text-sm',
                side.isBye && 'text-muted-foreground italic',
                !side.isBye && side.teamId == null && 'text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'flex min-w-0 items-center gap-1',
                  isWinner && 'font-semibold',
                )}
              >
                {isChampionSide ? (
                  <Trophy
                    aria-label="Champion"
                    className="size-3.5 shrink-0 text-amber-500"
                  />
                ) : null}
                <span className="truncate">{sideLabel(side)}</span>
              </span>
              {bye ? null : (
                <span
                  className={cn(
                    'shrink-0 tabular-nums',
                    isWinner && 'font-semibold',
                  )}
                >
                  {game[key === 'sideA' ? 'scoreA' : 'scoreB'] ?? '–'}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PlacementList({ placement }: { placement: PlayoffPlacement[] }) {
  return (
    <div className="mt-5 border-t pt-4">
      <p className="mb-2 text-sm font-medium">Final placement</p>
      <ul className="grid gap-1 text-sm sm:grid-cols-2">
        {orderPlacement(placement).map((row) => (
          <li
            key={row.teamId}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  'inline-block size-2 shrink-0 rounded-full',
                  MEDAL_DOT[row.placement] ?? 'bg-muted-foreground/40',
                )}
              />
              <span
                className={cn(
                  'truncate font-medium',
                  MEDAL_TEXT[row.placement],
                )}
              >
                {row.placement}. {row.teamName ?? 'TBD'}
              </span>
            </span>
            {row.qualifyingRank != null && row.qualifyingRank > 0 ? (
              <span className="text-muted-foreground shrink-0 text-xs">
                Qualifying rank {row.qualifyingRank}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EventBracketCard({ eventId, eventStatus }: EventBracketCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const { data, isLoading, isError } = useGetBracket(eventId, revalidate);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Playoffs</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    );
  }

  const games = data?.games ?? [];
  if (!isError && games.length === 0) {
    return null;
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Playoffs</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            Playoff bracket could not be loaded
          </p>
        </CardContent>
      </Card>
    );
  }

  const columns = buildBracketColumns(games);
  const final = getFinalGame(games);
  const champion = getBracketChampion(games, data?.championTeamId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-primary">Playoffs</CardTitle>
      </CardHeader>
      <CardContent>
        {champion ? (
          <div className="mb-4 flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <Trophy className="size-5 shrink-0 text-amber-500" />
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Champion
              </p>
              <p className="truncate font-semibold">{champion.teamName}</p>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-max items-stretch gap-4">
            {columns.map((column) => (
              <div
                key={column.key}
                className="flex w-64 shrink-0 flex-col gap-2"
              >
                <p
                  className={cn(
                    'text-xs font-semibold tracking-wide uppercase',
                    column.kind === 'third-place'
                      ? 'text-amber-700 dark:text-amber-500'
                      : 'text-muted-foreground',
                  )}
                >
                  {column.label}
                </p>
                <div
                  className={cn(
                    'flex flex-1 flex-col justify-around gap-3',
                    column.kind === 'third-place' &&
                      'bg-muted/30 rounded-lg border border-dashed p-2',
                  )}
                >
                  {column.games.map((game) => (
                    <GameCell
                      key={game.gameNo}
                      game={game}
                      isFinal={game.gameNo === final?.gameNo}
                      championTeamId={data?.championTeamId}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {data && data.placement.length > 0 ? (
          <PlacementList placement={data.placement} />
        ) : null}
      </CardContent>
    </Card>
  );
}

export { EventBracketCard };
