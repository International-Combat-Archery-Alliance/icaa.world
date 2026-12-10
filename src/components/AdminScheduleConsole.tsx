import { Fragment, useEffect, useState } from 'react';
import { Info, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { DateTime } from 'luxon';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  useCreateGame,
  useDeleteGame,
  useGeneratePlayoffs,
  useGenerateSchedule,
  useGetEventTeams,
  useGetEvent,
  useGetGames,
  useInvalidateEventSchedule,
  useUpdateEvent,
  useUpdateEventDataAfterMutate,
  useUpdateGameSchedule,
  useUpdateGameScore,
  useUpdateGameFormat,
} from '@/hooks/useEvent';
import type { Event, Game, Team } from '@/hooks/useEvent';
import type { MatchFormat, Tiebreaker } from '@/api/events';
import {
  DEFAULT_TIEBREAKERS,
  resolveTiebreakers,
  TIEBREAKER_LABELS,
  TIEBREAKER_OPTIONS,
} from '@/lib/tiebreakers';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import {
  groupGamesByRound,
  roundLabel,
  type GameRoundGroup,
} from '@/lib/gameSchedule';
import { summarizeMatchFormats } from '@/lib/matchFormat';

interface AdminScheduleConsoleProps {
  eventId: string;
}

const RESULT_STATUSES = [
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'FORFEIT',
  'DOUBLE_FORFEIT',
  'CANCELLED',
] as const;

const RESULT_STATUS_LABELS: Record<(typeof RESULT_STATUSES)[number], string> = {
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'Live',
  COMPLETED: 'Completed',
  FORFEIT: 'Forfeit',
  DOUBLE_FORFEIT: 'Double forfeit',
  CANCELLED: 'Cancelled',
};

const DELETABLE_STATUSES = new Set(['SCHEDULED', 'BYE', 'CANCELLED']);
const RESOLVED_PLAYOFF_STATUSES = new Set([
  'COMPLETED',
  'FORFEIT',
  'DOUBLE_FORFEIT',
  'BYE',
]);

const EVENT_STATUS_LABELS: Record<string, string> = {
  SETUP: 'Setup',
  QUALIFYING: 'Qualifying',
  PLAYOFFS: 'Playoffs',
  FINALIZED: 'Finalized',
};

// A sentinel select value: null teamId is how the API expresses a TBD bracket
// slot, and Select cannot use an empty string for a meaningful option.
const TBD_TEAM = '__tbd__';

function errorText(error: unknown): string | null {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim() !== '') {
      return message;
    }
  }
  return null;
}

// The event PATCH body is the writable Event shape, not the full response:
// readOnly fields such as version, signUpStats, and championTeamId must not be
// sent back. Keeping this in one place prevents a partial body from clearing
// newer metadata such as playoffFieldSize or tiebreakers.
function eventWriteBody(event: Event): Event {
  return {
    name: event.name,
    location: event.location,
    timeZone: event.timeZone,
    startTime: event.startTime,
    endTime: event.endTime,
    registrationCloseTime: event.registrationCloseTime,
    registrationOptions: event.registrationOptions,
    allowedTeamSizeRange: event.allowedTeamSizeRange,
    status: event.status,
    tiebreakers: event.tiebreakers,
    rulesDocLink: event.rulesDocLink,
    imageName: event.imageName,
    media: event.media,
    playoffFieldSize: event.playoffFieldSize,
  } as Event;
}

function parseMatchFormat(input: {
  targetScore: string;
  timeLimitMinutes: string;
  notes: string;
}): { value: MatchFormat | null; error: string | null } {
  const scoreText = input.targetScore.trim();
  const timeText = input.timeLimitMinutes.trim();
  const notesText = input.notes.trim();

  let targetScore: number | null = null;
  if (scoreText !== '') {
    const parsed = Number(scoreText);
    if (!Number.isInteger(parsed) || parsed < 1) {
      return {
        value: null,
        error: 'Points to win must be a whole number of at least 1.',
      };
    }
    targetScore = parsed;
  }

  let timeLimitSeconds: number | null = null;
  if (timeText !== '') {
    const parsed = Number(timeText);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return {
        value: null,
        error: 'Time limit must be a positive number of minutes.',
      };
    }
    timeLimitSeconds = Math.round(parsed * 60);
  }

  if (notesText.length > 500) {
    return {
      value: null,
      error: 'Match format notes must be 500 characters or fewer.',
    };
  }

  if (targetScore === null && timeLimitSeconds === null && notesText === '') {
    return { value: null, error: null };
  }

  return {
    value: {
      targetScore,
      timeLimitSeconds,
      notes: notesText === '' ? null : notesText,
    },
    error: null,
  };
}

function MatchFormatFields({
  idPrefix,
  targetScore,
  timeLimitMinutes,
  notes,
  onTargetScoreChange,
  onTimeLimitChange,
  onNotesChange,
  title = 'Match format (optional)',
  disabled = false,
}: {
  idPrefix: string;
  targetScore: string;
  timeLimitMinutes: string;
  notes: string;
  onTargetScoreChange: (value: string) => void;
  onTimeLimitChange: (value: string) => void;
  onNotesChange: (value: string) => void;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{title}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label
          className="flex flex-col gap-1 text-sm"
          htmlFor={`${idPrefix}-target-score`}
        >
          Points to win
          <Input
            id={`${idPrefix}-target-score`}
            type="number"
            min={1}
            value={targetScore}
            onChange={(event) => onTargetScoreChange(event.target.value)}
            placeholder="e.g. 7"
            disabled={disabled}
          />
        </label>
        <label
          className="flex flex-col gap-1 text-sm"
          htmlFor={`${idPrefix}-time-limit`}
        >
          Time limit (minutes)
          <Input
            id={`${idPrefix}-time-limit`}
            type="number"
            min={1}
            step="0.5"
            value={timeLimitMinutes}
            onChange={(event) => onTimeLimitChange(event.target.value)}
            placeholder="e.g. 20"
            disabled={disabled}
          />
        </label>
      </div>
      <Textarea
        id={`${idPrefix}-format-notes`}
        value={notes}
        onChange={(event) => onNotesChange(event.target.value)}
        placeholder="e.g. Higher score wins when time expires; tie goes to sudden death."
        disabled={disabled}
      />
      <p className="text-muted-foreground text-xs">
        Displayed with the game. Leave blank for no special match rules.
      </p>
    </div>
  );
}

function AdminScheduleConsole({ eventId }: AdminScheduleConsoleProps) {
  const invalidateSchedule = useInvalidateEventSchedule();
  const { data: gamesData, isLoading: gamesLoading } = useGetGames(
    eventId,
    false,
  );
  const { data: eventData, refetch: refetchEvent } = useGetEvent(eventId);
  const updateEvent = useUpdateEvent();
  const updateEventCache = useUpdateEventDataAfterMutate();
  const { data: eventTeamsData } = useGetEventTeams(eventId);
  const generateMutation = useGenerateSchedule();
  const generatePlayoffsMutation = useGeneratePlayoffs();
  const deleteMutation = useDeleteGame();

  const [format, setFormat] = useState<'ROUND_ROBIN' | 'SWISS'>('ROUND_ROBIN');
  const [mirror, setMirror] = useState(false);
  const [round, setRound] = useState('');
  const [replace, setReplace] = useState(false);
  const [scheduleTargetScore, setScheduleTargetScore] = useState('');
  const [scheduleTimeLimitMinutes, setScheduleTimeLimitMinutes] = useState('');
  const [scheduleFormatNotes, setScheduleFormatNotes] = useState('');
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedCount, setGeneratedCount] = useState<number | null>(null);
  const [numTeams, setNumTeams] = useState('');
  const [savingFieldSize, setSavingFieldSize] = useState(false);
  const [fieldSizeMessage, setFieldSizeMessage] = useState<string | null>(null);
  const [playoffError, setPlayoffError] = useState<string | null>(null);
  const [playoffCount, setPlayoffCount] = useState<number | null>(null);
  // undefined = closed, null = create, Game = edit
  const [editorGame, setEditorGame] = useState<Game | null | undefined>(
    undefined,
  );
  const [formatRound, setFormatRound] = useState<GameRoundGroup | null>(null);
  const [deletingGame, setDeletingGame] = useState<Game | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [finalizeDialogOpen, setFinalizeDialogOpen] = useState(false);
  const [finalizePending, setFinalizePending] = useState(false);
  const [finalizeMessage, setFinalizeMessage] = useState<string | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);

  const teams: Team[] = eventTeamsData?.teams.map((item) => item.team) ?? [];

  const rounds = groupGamesByRound(gamesData?.games ?? []);
  const playoffGames = (gamesData?.games ?? []).filter(
    (game) => game.phase === 'PLAYOFF',
  );
  const hasPlayoffBracket = playoffGames.length > 0;
  const hasPlayoffResult = playoffGames.some((game) =>
    ['COMPLETED', 'FORFEIT', 'DOUBLE_FORFEIT', 'IN_PROGRESS'].includes(
      game.status,
    ),
  );
  const qualifyingGames = (gamesData?.games ?? []).filter(
    (game) => game.phase === 'QUALIFYING',
  );
  const unresolvedQualifying = qualifyingGames.filter(
    (game) => game.status === 'SCHEDULED' || game.status === 'IN_PROGRESS',
  ).length;
  const maxRound = qualifyingGames.reduce(
    (max, game) => Math.max(max, game.round),
    0,
  );
  const nextRound = maxRound + 1;
  const unresolvedInLatestRound = qualifyingGames.filter(
    (game) =>
      game.round === maxRound &&
      (game.status === 'SCHEDULED' || game.status === 'IN_PROGRESS'),
  ).length;
  const defaultRound = maxRound || 1;
  const defaultSeq =
    qualifyingGames
      .filter((game) => game.round === defaultRound)
      .reduce((max, game) => Math.max(max, game.seq), 0) + 1;

  const currentEvent = eventData?.event;
  const eventStatus = currentEvent?.status ?? 'SETUP';
  const isFinalized = eventStatus === 'FINALIZED';
  const qualifyingLocked =
    isFinalized || hasPlayoffBracket || eventStatus !== 'QUALIFYING';
  const savedPlayoffFieldSize = currentEvent?.playoffFieldSize;

  useEffect(() => {
    setNumTeams(
      savedPlayoffFieldSize != null ? String(savedPlayoffFieldSize) : '',
    );
  }, [savedPlayoffFieldSize]);
  const totalGames = gamesData?.games.length ?? 0;
  const unresolvedGames = (gamesData?.games ?? []).filter((game) => {
    if (game.phase === 'PLAYOFF') {
      return !RESOLVED_PLAYOFF_STATUSES.has(game.status);
    }
    return game.status === 'SCHEDULED' || game.status === 'IN_PROGRESS';
  }).length;
  const canFinalize =
    currentEvent !== undefined &&
    !isFinalized &&
    (eventStatus === 'QUALIFYING' || eventStatus === 'PLAYOFFS') &&
    !gamesLoading &&
    gamesData !== undefined &&
    totalGames > 0 &&
    unresolvedGames === 0;

  const onFinalize = async () => {
    setFinalizeError(null);
    setFinalizeMessage(null);
    setFinalizePending(true);
    try {
      // PATCH is a full event replacement. Refetch first so this tab cannot
      // overwrite edits (including a concurrent finalize) made since load.
      const latest = await refetchEvent();
      const latestEvent = latest.data?.event;
      if (!latestEvent) {
        setFinalizeError('Could not refresh the event. Try again.');
        return;
      }
      if (latestEvent.status === 'FINALIZED') {
        updateEventCache(latestEvent);
        setFinalizeDialogOpen(false);
        setFinalizeMessage('This event is already finalized.');
        return;
      }

      const body = {
        ...eventWriteBody(latestEvent),
        status: 'FINALIZED',
      } as Event;

      const response = await updateEvent.mutateAsync({
        body,
        path: { id: latestEvent.id },
      });
      updateEventCache(response.event);
      invalidateSchedule(eventId);
      setFinalizeDialogOpen(false);
      setFinalizeMessage(
        'Event finalized. Schedule and results are now locked.',
      );
    } catch (error) {
      setFinalizeError(
        error instanceof Error
          ? error.message
          : 'Finalize refused. Resolve remaining games and try again.',
      );
      // A refused finalize usually means the schedule changed under us.
      invalidateSchedule(eventId);
      void refetchEvent();
    } finally {
      setFinalizePending(false);
    }
  };

  const onStartQualifying = async () => {
    setGenerateError(null);
    try {
      const latest = await refetchEvent();
      const latestEvent = latest.data?.event;
      if (!latestEvent) {
        setGenerateError('Could not refresh the event. Try again.');
        return;
      }
      const response = await updateEvent.mutateAsync({
        body: { ...eventWriteBody(latestEvent), status: 'QUALIFYING' } as Event,
        path: { id: latestEvent.id },
      });
      updateEventCache(response.event);
    } catch (error) {
      setGenerateError(
        errorText(error) ?? 'Could not start qualifying for this event.',
      );
    }
  };

  const onGenerate = () => {
    setGenerateError(null);
    setGeneratedCount(null);
    const matchFormat = parseMatchFormat({
      targetScore: scheduleTargetScore,
      timeLimitMinutes: scheduleTimeLimitMinutes,
      notes: scheduleFormatNotes,
    });
    if (matchFormat.error !== null) {
      setGenerateError(matchFormat.error);
      return;
    }
    generateMutation.mutate(
      {
        path: { eventId },
        body: {
          format,
          matchFormat: matchFormat.value,
          mirror: format === 'ROUND_ROBIN' ? mirror : undefined,
          round: format === 'SWISS' && round !== '' ? Number(round) : undefined,
          replace: replace ? true : undefined,
        },
      },
      {
        onSuccess: (response) => {
          setGeneratedCount(response.games?.length ?? 0);
          invalidateSchedule(eventId);
        },
        onError: (error) => {
          setGenerateError(
            errorText(error) ??
              'Generation refused. Check event state and replace flag.',
          );
        },
      },
    );
  };

  const savePlayoffFieldSize = async (size: number | null) => {
    // PATCH is a full event replacement. Refresh first so this tab cannot
    // overwrite edits made since the event loaded.
    const latest = await refetchEvent();
    const latestEvent = latest.data?.event;
    if (!latestEvent) {
      throw new Error('Could not refresh the event. Try again.');
    }
    const response = await updateEvent.mutateAsync({
      body: { ...eventWriteBody(latestEvent), playoffFieldSize: size } as Event,
      path: { id: latestEvent.id },
    });
    updateEventCache(response.event);
    return response.event;
  };

  const onSavePlayoffFieldSize = async () => {
    setPlayoffError(null);
    setFieldSizeMessage(null);
    const trimmed = numTeams.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (
      parsed !== null &&
      (!Number.isInteger(parsed) || parsed < 3 || parsed > 16)
    ) {
      setPlayoffError(
        'Playoff field size must be a whole number between 3 and 16, or blank for every eligible team.',
      );
      return;
    }
    setSavingFieldSize(true);
    try {
      await savePlayoffFieldSize(parsed);
      setFieldSizeMessage(
        parsed === null
          ? 'Playoff field size cleared.'
          : `Playoff field size saved: ${parsed} teams.`,
      );
    } catch (error) {
      setPlayoffError(
        errorText(error) ?? 'Could not save the playoff field size.',
      );
    } finally {
      setSavingFieldSize(false);
    }
  };

  const onGeneratePlayoffs = async () => {
    setPlayoffError(null);
    setPlayoffCount(null);
    setFieldSizeMessage(null);
    const trimmed = numTeams.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (
      parsed !== null &&
      (!Number.isInteger(parsed) || parsed < 3 || parsed > 16)
    ) {
      setPlayoffError(
        'Playoff field size must be a whole number between 3 and 16, or blank for every eligible team.',
      );
      return;
    }

    if (parsed !== (currentEvent?.playoffFieldSize ?? null)) {
      setSavingFieldSize(true);
      try {
        await savePlayoffFieldSize(parsed);
      } catch (error) {
        setPlayoffError(
          errorText(error) ?? 'Could not save the playoff field size.',
        );
        setSavingFieldSize(false);
        return;
      }
      setSavingFieldSize(false);
    }

    generatePlayoffsMutation.mutate(
      {
        path: { eventId },
        body: { type: 'SINGLE_ELIMINATION' },
      },
      {
        onSuccess: (response) => {
          setPlayoffCount(response.games?.length ?? 0);
        },
        onError: (error) => {
          setPlayoffError(
            errorText(error) ??
              'Playoff generation refused. Check event state, qualifying results, and the field size.',
          );
        },
      },
    );
  };

  const confirmDelete = () => {
    if (!deletingGame) return;
    setDeleteError(null);
    deleteMutation.mutate(
      { path: { eventId, gameNo: deletingGame.gameNo } },
      {
        onSuccess: () => {
          invalidateSchedule(eventId);
          setDeletingGame(null);
        },
        onError: (error) => {
          setDeleteError(errorText(error) ?? 'Delete refused.');
        },
      },
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-primary">Generate schedule</CardTitle>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap">
            <label
              className="flex flex-col gap-1 text-sm"
              htmlFor="schedule-format"
            >
              Format
              <Select
                value={format}
                onValueChange={(value) =>
                  setFormat(value as 'ROUND_ROBIN' | 'SWISS')
                }
                disabled={qualifyingLocked}
              >
                <SelectTrigger id="schedule-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ROUND_ROBIN">Round robin</SelectItem>
                  <SelectItem value="SWISS">Swiss (one round)</SelectItem>
                </SelectContent>
              </Select>
            </label>
            {format === 'ROUND_ROBIN' ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={mirror}
                  onChange={(event) => setMirror(event.target.checked)}
                  disabled={qualifyingLocked}
                />
                Mirror (home/away reversed second leg)
              </label>
            ) : (
              <label
                className="flex flex-col gap-1 text-sm"
                htmlFor="swiss-round"
              >
                Round (blank for next)
                <Input
                  id="swiss-round"
                  type="number"
                  min={1}
                  value={round}
                  onChange={(event) => setRound(event.target.value)}
                  className="w-32"
                  disabled={qualifyingLocked}
                />
              </label>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={replace}
                onChange={(event) => setReplace(event.target.checked)}
                disabled={qualifyingLocked}
              />
              Replace unplayed games (keeps recorded results)
            </label>
          </div>
          <MatchFormatFields
            idPrefix="schedule-format"
            title="Qualifying match format (optional)"
            targetScore={scheduleTargetScore}
            timeLimitMinutes={scheduleTimeLimitMinutes}
            notes={scheduleFormatNotes}
            onTargetScoreChange={setScheduleTargetScore}
            onTimeLimitChange={setScheduleTimeLimitMinutes}
            onNotesChange={setScheduleFormatNotes}
            disabled={qualifyingLocked}
          />
          {format === 'SWISS' ? (
            <div className="space-y-1 text-sm">
              <p className="text-muted-foreground">
                Swiss is generated one round at a time from prior results. Enter
                or confirm every score in the current round, then generate again
                with Round blank to pair round {nextRound}.
              </p>
              {unresolvedInLatestRound > 0 ? (
                <p className="text-amber-700">
                  Round {maxRound} still has {unresolvedInLatestRound}{' '}
                  unresolved game{unresolvedInLatestRound === 1 ? '' : 's'}.
                  Generating the next round now will pair from incomplete
                  standings.
                </p>
              ) : null}
            </div>
          ) : null}
          {eventStatus === 'SETUP' ? (
            <div className="space-y-2">
              <p className="text-muted-foreground text-sm">
                Start qualifying to unlock schedule generation and score entry.
              </p>
              <Button
                onClick={onStartQualifying}
                disabled={updateEvent.isPending}
              >
                {updateEvent.isPending ? 'Starting…' : 'Start qualifying'}
              </Button>
            </div>
          ) : null}
          <div className="flex items-center gap-4">
            <Button
              onClick={onGenerate}
              disabled={qualifyingLocked || generateMutation.isPending}
            >
              {generateMutation.isPending ? 'Generating…' : 'Generate'}
            </Button>
            {generatedCount !== null ? (
              <p className="text-sm">Generated {generatedCount} games.</p>
            ) : null}
            {generateError !== null ? (
              <p className="text-destructive text-sm">{generateError}</p>
            ) : null}
          </div>
          {hasPlayoffBracket ? (
            <p className="text-sm text-amber-700">
              Qualifying is locked after the playoff bracket is generated.
            </p>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Playoffs</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="text-muted-foreground text-sm">
            Generate a single-elimination bracket from the current qualified
            standings. Registration must be closed, the event in progress, and
            no playoff result recorded.
          </p>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <label
              className="flex flex-col gap-1 text-sm"
              htmlFor="playoff-field-size"
            >
              Playoff field size
              <Input
                id="playoff-field-size"
                type="number"
                min={3}
                max={16}
                placeholder="All eligible"
                value={numTeams}
                onChange={(event) => {
                  setNumTeams(event.target.value);
                  setPlayoffError(null);
                  setPlayoffCount(null);
                  setFieldSizeMessage(null);
                }}
                className="w-40"
                disabled={qualifyingLocked}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              onClick={onSavePlayoffFieldSize}
              disabled={qualifyingLocked || savingFieldSize}
            >
              {savingFieldSize ? 'Saving…' : 'Save field size'}
            </Button>
            <Button
              onClick={onGeneratePlayoffs}
              disabled={
                isFinalized ||
                hasPlayoffResult ||
                savingFieldSize ||
                generatePlayoffsMutation.isPending
              }
            >
              {generatePlayoffsMutation.isPending
                ? 'Generating…'
                : 'Generate playoff bracket'}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {numTeams.trim() === ''
              ? 'Leave blank to include every eligible team.'
              : `Top ${numTeams} teams qualify.`}{' '}
            The public projected bracket uses this setting.
          </p>
          <p className="text-muted-foreground text-sm">
            Match formats are set per round after the bracket is generated.
          </p>
          {hasPlayoffBracket ? (
            <p className="text-sm text-amber-700">
              {hasPlayoffResult
                ? 'The bracket has results; generation is locked.'
                : 'Regenerating replaces the unplayed bracket. The qualifying field is locked.'}
            </p>
          ) : null}
          {fieldSizeMessage !== null ? (
            <p className="text-sm text-green-700">{fieldSizeMessage}</p>
          ) : null}
          {unresolvedQualifying > 0 ? (
            <p className="text-sm text-amber-700">
              {unresolvedQualifying} qualifying game
              {unresolvedQualifying === 1 ? '' : 's'} still scheduled or live.
              Seeds come from the current standings, so resolve them first for a
              final field.
            </p>
          ) : null}
          {playoffCount !== null ? (
            <p className="text-sm text-green-700">
              Generated {playoffCount} playoff games.
            </p>
          ) : null}
          {playoffError !== null ? (
            <p className="text-destructive text-sm">{playoffError}</p>
          ) : null}
        </CardContent>
      </Card>
      <TiebreakerEditor eventId={eventId} locked={qualifyingLocked} />
      <Card className="min-w-0">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-primary">Games &amp; scores</CardTitle>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setEditorGame(null)}
            disabled={qualifyingLocked}
          >
            <Plus />
            Add game
          </Button>
        </CardHeader>
        <CardContent className="min-w-0">
          {gamesLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (gamesData?.games ?? []).length === 0 ? (
            <p>No schedule yet</p>
          ) : (
            <Table data-testid="games-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">Game</TableHead>
                  <TableHead>Home</TableHead>
                  <TableHead>Away</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Home score</TableHead>
                  <TableHead>Away score</TableHead>
                  <TableHead>Forfeit</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rounds.map((group) => {
                  const formatSummary = summarizeMatchFormats(group.games);
                  return (
                    <Fragment key={group.key}>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableCell
                          colSpan={8}
                          className="text-muted-foreground py-2 text-xs font-semibold tracking-wide uppercase"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-2">
                              {group.phase === 'PLAYOFF' ? (
                                <Badge
                                  variant="secondary"
                                  className="normal-case"
                                >
                                  Playoffs
                                </Badge>
                              ) : null}
                              <span>
                                {roundLabel(group, gamesData?.games ?? [])}
                                {formatSummary ? ` · ${formatSummary}` : ''}
                              </span>
                            </span>
                            {group.games.some(
                              (game) => game.status !== 'BYE',
                            ) ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="normal-case"
                                disabled={isFinalized}
                                onClick={() => setFormatRound(group)}
                              >
                                Set format
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                      {group.games.map((game) => (
                        <ScoreRow
                          key={game.gameNo}
                          eventId={eventId}
                          game={game}
                          locked={
                            isFinalized ||
                            (hasPlayoffBracket && game.phase === 'QUALIFYING')
                          }
                          onEdit={() => setEditorGame(game)}
                          onDelete={() => {
                            setDeleteError(null);
                            setDeletingGame(game);
                          }}
                        />
                      ))}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-primary">Finalize event</CardTitle>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-3">
          <div className="bg-muted/40 flex gap-3 rounded-md border p-3">
            <Info className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-1 text-sm">
              <p className="font-medium">What finalizing does</p>
              <p className="text-muted-foreground">
                Finalizing marks the event complete and locks its schedule and
                results. Score entry, schedule generation, and game edits are
                disabled. All games must be completed or cancelled first, and
                standings remain visible from the completed games.
              </p>
              <p className="text-muted-foreground">
                Finalization is currently permanent; the event cannot be
                reopened after this.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">Current status:</span>
            <Badge variant={isFinalized ? 'secondary' : 'outline'}>
              {EVENT_STATUS_LABELS[eventStatus] ?? eventStatus}
            </Badge>
            {isFinalized ? (
              <span className="text-muted-foreground inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" />
                Schedule and results are locked.
              </span>
            ) : null}
          </div>
          <p className="text-muted-foreground text-sm">
            {totalGames === 0
              ? 'Add a schedule before finalizing the event.'
              : unresolvedGames > 0
                ? `${unresolvedGames} unresolved game${
                    unresolvedGames === 1 ? '' : 's'
                  } (scheduled or in progress) must be finished or cancelled before finalizing.`
                : 'No unresolved games (scheduled or in progress).'}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setFinalizeError(null);
                setFinalizeMessage(null);
                setFinalizeDialogOpen(true);
              }}
              disabled={!canFinalize || finalizePending}
            >
              {finalizePending ? 'Finalizing…' : 'Finalize event'}
            </Button>
            {finalizeMessage !== null ? (
              <p className="text-sm text-green-700">{finalizeMessage}</p>
            ) : null}
            {finalizeError !== null ? (
              <p className="text-destructive text-sm">{finalizeError}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <GameEditorDialog
        eventId={eventId}
        game={editorGame}
        open={editorGame !== undefined}
        onOpenChange={(open) => {
          if (!open) setEditorGame(undefined);
        }}
        teams={teams}
        eventTimeZone={eventData?.event.timeZone}
        defaultRound={defaultRound}
        defaultSeq={defaultSeq}
        onSaved={() => invalidateSchedule(eventId)}
      />

      <RoundFormatDialog
        eventId={eventId}
        group={formatRound}
        allGames={gamesData?.games ?? []}
        open={formatRound !== null}
        onOpenChange={(open) => {
          if (!open) setFormatRound(null);
        }}
        onSaved={() => {
          invalidateSchedule(eventId);
          setFormatRound(null);
        }}
        onRefresh={() => invalidateSchedule(eventId)}
      />

      <AlertDialog
        open={deletingGame !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingGame(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete game {deletingGame?.gameNo}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deletingGame
                ? `${teamShort(deletingGame, 'sideA')} vs ${teamShort(
                    deletingGame,
                    'sideB',
                  )}, round ${deletingGame.round}. `
                : ''}
              Only unplayed qualifying games can be deleted. Playoff games are
              fixed by the bracket and cannot be removed. Recorded results are
              never removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError !== null ? (
            <p className="text-destructive text-sm">{deleteError}</p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={(event) => {
                event.preventDefault();
                confirmDelete();
              }}
            >
              {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={finalizeDialogOpen}
        onOpenChange={(open) => {
          if (!open && !finalizePending) setFinalizeDialogOpen(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Finalize event?</AlertDialogTitle>
            <AlertDialogDescription>
              Finalizing locks the schedule and results for this event. The
              event cannot be reopened yet. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          {finalizeError !== null ? (
            <p className="text-destructive text-sm">{finalizeError}</p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={finalizePending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={finalizePending}
              onClick={(event) => {
                event.preventDefault();
                void onFinalize();
              }}
            >
              {finalizePending ? 'Finalizing…' : 'Finalize event'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function RoundFormatDialog({
  eventId,
  group,
  allGames,
  open,
  onOpenChange,
  onSaved,
  onRefresh,
}: {
  eventId: string;
  group: GameRoundGroup | null;
  allGames: Game[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const updateFormat = useUpdateGameFormat();
  const [targetScore, setTargetScore] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('');
  const [formatNotes, setFormatNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [mixed, setMixed] = useState(false);

  useEffect(() => {
    if (!open || !group) return;
    const formats = group.games
      .filter((game) => game.status !== 'BYE')
      .map((game) => game.matchFormat ?? null);
    const first = formats[0] ?? null;
    const uniform = formats.every(
      (format) => JSON.stringify(format) === JSON.stringify(first),
    );
    setMixed(!uniform);
    setTargetScore(
      uniform && first?.targetScore != null ? String(first.targetScore) : '',
    );
    setTimeLimitMinutes(
      uniform && first?.timeLimitSeconds != null
        ? String(first.timeLimitSeconds / 60)
        : '',
    );
    setFormatNotes(uniform ? (first?.notes ?? '') : '');
    setError(null);
  }, [open, group]);

  const games = group?.games.filter((game) => game.status !== 'BYE') ?? [];
  const label = group
    ? `${group.phase === 'PLAYOFF' ? 'Playoffs · ' : ''}${roundLabel(group, allGames)}`
    : 'Round';

  const onSave = async () => {
    if (!group) return;
    const parsed = parseMatchFormat({
      targetScore,
      timeLimitMinutes,
      notes: formatNotes,
    });
    if (parsed.error !== null) {
      setError(parsed.error);
      return;
    }
    if (games.length === 0) {
      setError('This round has no games to update.');
      return;
    }

    setPending(true);
    setError(null);
    const results = await Promise.allSettled(
      games.map((game) =>
        updateFormat.mutateAsync({
          path: { eventId, gameNo: game.gameNo },
          body: { matchFormat: parsed.value, version: game.version },
        }),
      ),
    );
    setPending(false);
    const failed = results.filter(
      (result) => result.status === 'rejected',
    ).length;
    if (failed > 0) {
      setError(
        `${failed} of ${games.length} games could not be updated. The round may have changed; refresh and try again.`,
      );
      onRefresh();
      return;
    }
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Match format — {label}</DialogTitle>
          <DialogDescription>
            Applies to {games.length} game{games.length === 1 ? '' : 's'} in
            this round. You can still override an individual game later.
          </DialogDescription>
        </DialogHeader>

        {mixed ? (
          <p className="text-sm text-amber-700">
            This round currently has different formats. Saving will replace all
            of them with the format below.
          </p>
        ) : null}

        <MatchFormatFields
          idPrefix="round-format"
          targetScore={targetScore}
          timeLimitMinutes={timeLimitMinutes}
          notes={formatNotes}
          onTargetScoreChange={setTargetScore}
          onTimeLimitChange={setTimeLimitMinutes}
          onNotesChange={setFormatNotes}
          disabled={pending}
        />

        {error !== null ? (
          <p className="text-destructive text-sm">{error}</p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button type="button" onClick={onSave} disabled={pending}>
            {pending ? 'Saving…' : `Set format for ${games.length} games`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TiebreakerEditor({
  eventId,
  locked = false,
}: {
  eventId: string;
  locked?: boolean;
}) {
  const { data, isLoading, isError, refetch } = useGetEvent(eventId);
  const updateEvent = useUpdateEvent();
  const updateEventCache = useUpdateEventDataAfterMutate();
  const invalidateSchedule = useInvalidateEventSchedule();
  const [order, setOrder] = useState<Tiebreaker[]>(DEFAULT_TIEBREAKERS);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.event) {
      setOrder(resolveTiebreakers(data.event.tiebreakers));
    }
  }, [data]);

  const event = data?.event;

  if (isLoading) {
    return (
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle className="text-primary">Standings tiebreakers</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-20 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (isError || !event) {
    return null;
  }

  const onSave = async () => {
    setMessage(null);
    setError(null);
    if (new Set(order).size !== order.length) {
      setError('Each tiebreaker can only be used once.');
      return;
    }

    // PATCH is a full event replacement. Refresh first so a stale schedule-tab
    // snapshot cannot overwrite unrelated edits made since the event loaded.
    const latest = await refetch();
    const latestEvent = latest.data?.event;
    if (!latestEvent) {
      setError('Could not refresh the event. Try again.');
      return;
    }

    const body = {
      ...eventWriteBody(latestEvent),
      tiebreakers: order,
    } as Event;

    updateEvent.mutate(
      { body, path: { id: latestEvent.id } },
      {
        onSuccess: () => {
          updateEventCache({ ...latestEvent, tiebreakers: order });
          // Playoff placement derives its qualifying ranks from the tiebreak
          // order, so refresh the standings and bracket alongside the event.
          invalidateSchedule(latestEvent.id);
          setMessage('Tiebreaker order saved.');
        },
        onError: (mutationError: unknown) => {
          setError(
            errorText(mutationError) ?? 'Could not save the tiebreaker order.',
          );
        },
      },
    );
  };

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-primary">Standings tiebreakers</CardTitle>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        <p className="text-muted-foreground text-sm">
          Used for standings sorting and Swiss pairing. Omitted values fall back
          to Net Points, Wins, Points For, then Team Name.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {order.map((tiebreaker, index) => (
            <div key={index} className="space-y-2">
              <Label htmlFor={`tiebreaker-${index}`}>
                Priority {index + 1}
              </Label>
              <Select
                value={tiebreaker}
                disabled={locked}
                onValueChange={(value) => {
                  setOrder((current) => {
                    const next = [...current];
                    const existingIndex = next.indexOf(value as Tiebreaker);
                    if (existingIndex >= 0 && existingIndex !== index) {
                      next[existingIndex] = current[index];
                    }
                    next[index] = value as Tiebreaker;
                    return next;
                  });
                  setMessage(null);
                  setError(null);
                }}
              >
                <SelectTrigger id={`tiebreaker-${index}`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIEBREAKER_OPTIONS.map((option) => (
                    <SelectItem key={option} value={option}>
                      {TIEBREAKER_LABELS[option]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            size="sm"
            onClick={onSave}
            disabled={locked || updateEvent.isPending}
          >
            {updateEvent.isPending ? 'Saving…' : 'Save tiebreakers'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={locked}
            onClick={() => {
              setOrder([...DEFAULT_TIEBREAKERS]);
              setMessage(null);
              setError(null);
            }}
          >
            Use default
          </Button>
          {message !== null ? (
            <p className="text-sm text-green-700">{message}</p>
          ) : null}
          {error !== null ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

function teamShort(game: Game, side: 'sideA' | 'sideB'): string {
  const entry = game[side];
  if (entry.isBye) {
    return 'BYE';
  }
  return entry.teamName ?? 'TBD';
}

function ScoreRow({
  eventId,
  game,
  locked,
  onEdit,
  onDelete,
}: {
  eventId: string;
  game: Game;
  locked: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const invalidateSchedule = useInvalidateEventSchedule();
  const updateMutation = useUpdateGameScore();

  const [status, setStatus] = useState<string>(game.status);
  const [scoreA, setScoreA] = useState(game.scoreA?.toString() ?? '');
  const [scoreB, setScoreB] = useState(game.scoreB?.toString() ?? '');
  const [forfeitSide, setForfeitSide] = useState(game.forfeitSide ?? '');
  const [saveError, setSaveError] = useState<string | null>(null);
  const bothScoresEntered = scoreA.trim() !== '' && scoreB.trim() !== '';
  // Resync inputs only when fresh server data arrives (e.g. a sibling
  // live-poll or another admin saved): background polls with no changes
  // keep the same version and never clobber drafts.
  const [syncedVersion, setSyncedVersion] = useState(game.version);
  useEffect(() => {
    if (game.version !== syncedVersion) {
      setStatus(game.status);
      setScoreA(game.scoreA?.toString() ?? '');
      setScoreB(game.scoreB?.toString() ?? '');
      setForfeitSide(game.forfeitSide ?? '');
      setSyncedVersion(game.version);
      setSaveError(null);
    }
  }, [game, syncedVersion]);

  // Entering both scores is the normal completion path. Keep the status
  // dropdown in sync so the admin sees the row move to COMPLETED before
  // saving; clearing a score returns it to SCHEDULED.
  useEffect(() => {
    if (status === 'SCHEDULED' && bothScoresEntered) {
      setStatus('COMPLETED');
    } else if (status === 'COMPLETED' && !bothScoresEntered) {
      setStatus('SCHEDULED');
    }
  }, [status, bothScoresEntered]);

  if (game.status === 'BYE') {
    return (
      <TableRow
        data-game-no={game.gameNo}
        data-phase={game.phase}
        data-status={game.status}
      >
        <TableCell className="text-center">{game.gameNo}</TableCell>
        <TableCell>{teamShort(game, 'sideA')}</TableCell>
        <TableCell>{teamShort(game, 'sideB')}</TableCell>
        <TableCell>BYE</TableCell>
        <TableCell>–</TableCell>
        <TableCell>–</TableCell>
        <TableCell>–</TableCell>
        <TableCell>
          {game.phase === 'PLAYOFF' ? null : (
            <Button
              type="button"
              size="icon"
              variant="outline"
              title="Delete bye"
              onClick={onDelete}
              disabled={locked}
            >
              <Trash2 />
            </Button>
          )}
        </TableCell>
      </TableRow>
    );
  }

  const saveResult = (overrideStatus?: string) => {
    setSaveError(null);
    if (overrideStatus === 'COMPLETED' && !bothScoresEntered) {
      setSaveError('Enter both scores before finishing the game.');
      return;
    }
    let effectiveStatus = overrideStatus ?? status;
    if (effectiveStatus === 'SCHEDULED' && bothScoresEntered) {
      effectiveStatus = 'COMPLETED';
    } else if (effectiveStatus === 'COMPLETED' && !bothScoresEntered) {
      effectiveStatus = 'SCHEDULED';
    }
    setStatus(effectiveStatus);
    const clearScores =
      effectiveStatus === 'SCHEDULED' || effectiveStatus === 'CANCELLED';
    updateMutation.mutate(
      {
        path: { eventId, gameNo: game.gameNo },
        body: {
          status: effectiveStatus as
            | 'SCHEDULED'
            | 'IN_PROGRESS'
            | 'COMPLETED'
            | 'FORFEIT'
            | 'DOUBLE_FORFEIT'
            | 'CANCELLED'
            | 'BYE',
          scoreA: clearScores || scoreA === '' ? null : Number(scoreA),
          scoreB: clearScores || scoreB === '' ? null : Number(scoreB),
          forfeitSide:
            effectiveStatus === 'FORFEIT' && forfeitSide !== ''
              ? (forfeitSide as 'A' | 'B')
              : undefined,
          version: game.version,
        },
      },
      {
        onSuccess: () => {
          invalidateSchedule(eventId);
        },
        onError: (error) => {
          invalidateSchedule(eventId);
          setSaveError(
            errorText(error) ??
              'Save refused — check values or refetch for the latest version.',
          );
        },
      },
    );
  };

  return (
    <TableRow
      data-game-no={game.gameNo}
      data-phase={game.phase}
      data-status={game.status}
    >
      <TableCell className="text-center">{game.gameNo}</TableCell>
      <TableCell>{teamShort(game, 'sideA')}</TableCell>
      <TableCell>{teamShort(game, 'sideB')}</TableCell>
      <TableCell>
        <Select value={status} onValueChange={setStatus} disabled={locked}>
          <SelectTrigger aria-label="Game status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RESULT_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {RESULT_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={0}
          value={scoreA}
          onChange={(event) => setScoreA(event.target.value)}
          aria-label={`Home score for game ${game.gameNo}`}
          className="w-20"
          disabled={locked}
        />
      </TableCell>
      <TableCell>
        <Input
          type="number"
          min={0}
          value={scoreB}
          onChange={(event) => setScoreB(event.target.value)}
          aria-label={`Away score for game ${game.gameNo}`}
          className="w-20"
          disabled={locked}
        />
      </TableCell>
      <TableCell>
        <Select
          value={forfeitSide === '' ? 'none' : forfeitSide}
          onValueChange={(value) =>
            setForfeitSide(value === 'none' ? '' : value)
          }
          disabled={locked}
        >
          <SelectTrigger aria-label="Forfeit side">
            <SelectValue placeholder="–" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">–</SelectItem>
            <SelectItem value="A">Home</SelectItem>
            <SelectItem value="B">Away</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1">
            {status === 'SCHEDULED' ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => saveResult('IN_PROGRESS')}
                disabled={locked || updateMutation.isPending}
              >
                Start
              </Button>
            ) : null}
            {status === 'IN_PROGRESS' ? (
              <Button
                type="button"
                size="sm"
                onClick={() => saveResult('COMPLETED')}
                disabled={locked || updateMutation.isPending}
              >
                Finish
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant={status === 'IN_PROGRESS' ? 'outline' : 'default'}
              onClick={() => saveResult()}
              disabled={locked || updateMutation.isPending}
            >
              Save
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              title="Edit schedule"
              onClick={onEdit}
              disabled={locked || game.status !== 'SCHEDULED'}
            >
              <Pencil />
            </Button>
            {game.phase === 'PLAYOFF' ? null : (
              <Button
                type="button"
                size="icon"
                variant="outline"
                title="Delete game"
                onClick={onDelete}
                disabled={locked || !DELETABLE_STATUSES.has(game.status)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          {saveError !== null ? (
            <p className="text-destructive text-xs">{saveError}</p>
          ) : null}
        </div>
      </TableCell>
    </TableRow>
  );
}

function GameEditorDialog({
  eventId,
  game,
  open,
  onOpenChange,
  teams,
  eventTimeZone,
  defaultRound,
  defaultSeq,
  onSaved,
}: {
  eventId: string;
  game: Game | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teams: Team[];
  eventTimeZone: string | undefined;
  defaultRound: number;
  defaultSeq: number;
  onSaved: () => void;
}) {
  const createMutation = useCreateGame();
  const updateMutation = useUpdateGameSchedule();
  const [round, setRound] = useState(String(defaultRound));
  const [seq, setSeq] = useState(String(defaultSeq));
  const [sideA, setSideA] = useState('');
  const [sideB, setSideB] = useState('');
  const [startTime, setStartTime] = useState('');
  const [notes, setNotes] = useState('');
  const [targetScore, setTargetScore] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('');
  const [formatNotes, setFormatNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const playoff = game?.phase === 'PLAYOFF';
    setRound(String(game?.round ?? defaultRound));
    setSeq(String(game?.seq ?? defaultSeq));
    setSideA(game?.sideA.teamId ?? (playoff ? TBD_TEAM : ''));
    setSideB(game?.sideB.teamId ?? (playoff ? TBD_TEAM : ''));
    setStartTime(toDateTimeLocal(game?.startTime, eventTimeZone));
    setNotes(game?.notes ?? '');
    setTargetScore(game?.matchFormat?.targetScore?.toString() ?? '');
    setTimeLimitMinutes(
      game?.matchFormat?.timeLimitSeconds != null
        ? String(game.matchFormat.timeLimitSeconds / 60)
        : '',
    );
    setFormatNotes(game?.matchFormat?.notes ?? '');
    setError(null);
  }, [open, game, eventTimeZone, defaultRound, defaultSeq]);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const allowTbd = game?.phase === 'PLAYOFF';
  const bracketLocked = game?.phase === 'PLAYOFF';

  const onSave = () => {
    setError(null);
    const roundNumber = Number(round);
    const seqNumber = Number(seq);
    if (
      !Number.isInteger(roundNumber) ||
      roundNumber < 1 ||
      roundNumber > 99 ||
      !Number.isInteger(seqNumber) ||
      seqNumber < 1 ||
      seqNumber > 99
    ) {
      setError('Round and position must be whole numbers between 1 and 99.');
      return;
    }
    if (!allowTbd && (!sideA || !sideB)) {
      setError('Pick a home team and an away team.');
      return;
    }
    if (sideA !== TBD_TEAM && sideA === sideB) {
      setError('Home and away must be different teams.');
      return;
    }

    const matchFormat = parseMatchFormat({
      targetScore,
      timeLimitMinutes,
      notes: formatNotes,
    });
    if (matchFormat.error !== null) {
      setError(matchFormat.error);
      return;
    }

    const schedule = {
      // Playoff round/position are fixed by the bracket; send the stored
      // values so an unchanged save never trips the backend's edit guard.
      round: bracketLocked && game ? game.round : roundNumber,
      seq: bracketLocked && game ? game.seq : seqNumber,
      sideA: { teamId: sideA === TBD_TEAM ? null : sideA },
      sideB: { teamId: sideB === TBD_TEAM ? null : sideB },
      startTime: fromDateTimeLocal(startTime, eventTimeZone),
      notes: notes.trim() === '' ? null : notes.trim(),
      matchFormat: matchFormat.value,
    };
    const onSuccess = () => {
      onOpenChange(false);
      onSaved();
    };
    const onError = (mutationError: unknown) => {
      setError(errorText(mutationError) ?? 'Save refused.');
    };

    if (game) {
      updateMutation.mutate(
        {
          path: { eventId, gameNo: game.gameNo },
          body: { ...schedule, version: game.version },
        },
        { onSuccess, onError },
      );
    } else {
      createMutation.mutate(
        { path: { eventId }, body: schedule },
        { onSuccess, onError },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {game ? `Edit game ${game.gameNo}` : 'Add game'}
          </DialogTitle>
          <DialogDescription>
            Home is side A and Away is side B. Schedule edits are only allowed
            while the game is SCHEDULED.
            {bracketLocked
              ? ' Round and position are fixed by the bracket.'
              : ''}
            {allowTbd
              ? ' Playoff slots may be left TBD so a feeder result or an admin can fill them.'
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="game-round">Round</Label>
            <Input
              id="game-round"
              type="number"
              min={1}
              max={99}
              value={round}
              onChange={(event) => setRound(event.target.value)}
              disabled={bracketLocked}
            />
            {bracketLocked ? (
              <p className="text-muted-foreground text-xs">
                Fixed by the bracket
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="game-seq">Position in round</Label>
            <Input
              id="game-seq"
              type="number"
              min={1}
              max={99}
              value={seq}
              onChange={(event) => setSeq(event.target.value)}
              disabled={bracketLocked}
            />
            {bracketLocked ? (
              <p className="text-muted-foreground text-xs">
                Fixed by the bracket
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="game-home">Home team</Label>
            <Select value={sideA} onValueChange={setSideA}>
              <SelectTrigger id="game-home" className="w-full">
                <SelectValue placeholder="Select home team" />
              </SelectTrigger>
              <SelectContent>
                {allowTbd ? (
                  <SelectItem value={TBD_TEAM}>TBD</SelectItem>
                ) : null}
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id}>
                    <span className="inline-flex items-center gap-2">
                      <TeamInitialsBadge
                        name={team.name}
                        colors={team.colors}
                        className="h-5 w-5 text-[9px]"
                      />
                      {team.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="game-away">Away team</Label>
            <Select value={sideB} onValueChange={setSideB}>
              <SelectTrigger id="game-away" className="w-full">
                <SelectValue placeholder="Select away team" />
              </SelectTrigger>
              <SelectContent>
                {allowTbd ? (
                  <SelectItem value={TBD_TEAM}>TBD</SelectItem>
                ) : null}
                {teams.map((team) => (
                  <SelectItem key={team.id} value={team.id}>
                    <span className="inline-flex items-center gap-2">
                      <TeamInitialsBadge
                        name={team.name}
                        colors={team.colors}
                        className="h-5 w-5 text-[9px]"
                      />
                      {team.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="game-start">Start time (optional)</Label>
            <Input
              id="game-start"
              type="datetime-local"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="game-notes">Notes (optional)</Label>
            <Textarea
              id="game-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Field, court, or scheduling notes"
            />
          </div>
          <div className="sm:col-span-2">
            <MatchFormatFields
              idPrefix="game-format"
              targetScore={targetScore}
              timeLimitMinutes={timeLimitMinutes}
              notes={formatNotes}
              onTargetScoreChange={setTargetScore}
              onTimeLimitChange={setTimeLimitMinutes}
              onNotesChange={setFormatNotes}
            />
          </div>
        </div>

        {teams.length === 0 ? (
          <p className="text-destructive text-sm">
            No teams are assigned to this event. Add teams in Event Teams first.
          </p>
        ) : null}
        {error !== null ? (
          <p className="text-destructive text-sm">{error}</p>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onSave}
            disabled={isPending || teams.length === 0}
          >
            {isPending ? 'Saving…' : game ? 'Save changes' : 'Add game'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function toDateTimeLocal(
  value: string | null | undefined,
  timeZone: string | undefined,
): string {
  if (!value) return '';
  const date = DateTime.fromISO(value, { zone: timeZone });
  return date.isValid ? date.toFormat("yyyy-MM-dd'T'HH:mm") : '';
}

function fromDateTimeLocal(
  value: string,
  timeZone: string | undefined,
): string | null {
  if (value === '') return null;
  const date = DateTime.fromISO(value, { zone: timeZone });
  return date.isValid ? date.toUTC().toISO() : null;
}

export { AdminScheduleConsole };
