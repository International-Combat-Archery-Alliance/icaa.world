import { Trophy } from 'lucide-react';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  liveRevalidateInterval,
  useGetBracket,
  useGetProjectedBracket,
  useTeamColorMap,
} from '@/hooks/useEvent';
import type { Event, Game } from '@/hooks/useEvent';
import type { PlayoffPlacement } from '@/api/events';
import {
  buildBracketColumns,
  championSide,
  getBracketChampion,
  getFinalGame,
  getGameWinnerSide,
  isByeGame,
  sideLabel,
} from '@/lib/bracket';
import { cn } from '@/lib/utils';
import { matchFormatLabel, matchFormatTitle } from '@/lib/matchFormat';

interface EventBracketCardProps {
  eventId: string;
  eventStatus: Event['status'];
  mode?: 'official' | 'projected';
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

function GameCell({
  game,
  isFinal,
  championTeamId,
  teamColors,
}: {
  game: Game;
  isFinal: boolean;
  championTeamId?: string | null;
  teamColors: Map<string, string[]>;
}) {
  const winnerSide = getGameWinnerSide(game);
  const emphasisSide =
    game.status === 'COMPLETED' || game.status === 'FORFEIT'
      ? winnerSide
      : null;
  const bye = isByeGame(game);
  const live = game.status === 'IN_PROGRESS';
  const formatLabel = matchFormatLabel(game.matchFormat);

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
      {formatLabel ? (
        <p
          className="text-muted-foreground mb-2 text-[11px]"
          title={matchFormatTitle(game.matchFormat)}
        >
          {formatLabel}
        </p>
      ) : null}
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
                {side.seed != null ? (
                  <span className="text-muted-foreground shrink-0 text-[10px] font-semibold tabular-nums">
                    #{side.seed}
                  </span>
                ) : null}
                {!side.isBye && side.teamId ? (
                  <TeamInitialsBadge
                    name={side.teamName ?? 'TBD'}
                    colors={teamColors.get(side.teamId)}
                    className="h-5 w-5 text-[9px]"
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

function PlacementList({
  placement,
  teamColors,
}: {
  placement: PlayoffPlacement[];
  teamColors: Map<string, string[]>;
}) {
  return (
    <section
      aria-label="Final results"
      className="bg-muted/40 mb-5 rounded-lg border p-3 sm:p-4"
    >
      <div className="mb-3 flex items-center gap-2">
        <Trophy aria-hidden="true" className="size-4 shrink-0 text-amber-500" />
        <h3 className="text-sm font-semibold tracking-wide uppercase">
          Final Results
        </h3>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {placement.map((row) => (
          <li
            key={row.teamId}
            className="bg-card flex items-center gap-3 rounded-md border px-3 py-2 shadow-sm"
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
          </li>
        ))}
      </ol>
    </section>
  );
}

function EventBracketCard({
  eventId,
  eventStatus,
  mode = 'official',
}: EventBracketCardProps) {
  const revalidate = liveRevalidateInterval(eventStatus);
  const official = useGetBracket(
    mode === 'official' ? eventId : undefined,
    revalidate,
  );
  const projected = useGetProjectedBracket(
    mode === 'projected' ? eventId : undefined,
    revalidate,
  );
  const { data, isLoading, isError } =
    mode === 'projected' ? projected : official;
  const teamColors = useTeamColorMap(eventId);
  const title = mode === 'projected' ? 'Projected playoffs' : 'Playoffs';
  const description =
    mode === 'projected'
      ? 'Updates as qualifying results come in. The official bracket is generated after qualifying.'
      : 'Single-elimination bracket seeded from the qualifying standings.';

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">{title}</CardTitle>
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
    if (mode === 'projected') {
      return null;
    }
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">{title}</CardTitle>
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
        <CardTitle className="text-primary flex items-center gap-2">
          {title}
          {mode === 'projected' ? (
            <Badge variant="secondary">Projected</Badge>
          ) : null}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {mode === 'official' && champion ? (
          <div className="mb-4 flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900/60 dark:bg-amber-950/30">
            <Trophy className="size-5 shrink-0 text-amber-500" />
            <TeamInitialsBadge
              name={champion.teamName}
              colors={teamColors.get(champion.teamId)}
              className="h-7 w-7 text-[11px]"
            />
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                Champion
              </p>
              <p className="truncate font-semibold">{champion.teamName}</p>
            </div>
          </div>
        ) : null}

        {mode === 'official' && data && data.placement.length > 0 ? (
          <PlacementList placement={data.placement} teamColors={teamColors} />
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
                      teamColors={teamColors}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export { EventBracketCard };
