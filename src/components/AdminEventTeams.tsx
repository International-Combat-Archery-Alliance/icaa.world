import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TeamInitialsBadge } from '@/components/TeamInitialsBadge';
import {
  useGetAllTeams,
  useGetEvent,
  useGetEventTeams,
  useInvalidateEventTeams,
  useRemoveEventTeam,
  useSeedEventTeam,
} from '@/hooks/useEvent';
import type { EventTeam, Team } from '@/hooks/useEvent';

function AdminEventTeams({ eventId }: { eventId: string }) {
  const { data: eventData } = useGetEvent(eventId);
  const {
    data: eventTeamsData,
    isLoading,
    isError,
  } = useGetEventTeams(eventId);
  const {
    data: teamsData,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useGetAllTeams();
  const seedTeam = useSeedEventTeam();
  const removeTeam = useRemoveEventTeam();
  const invalidateEventTeams = useInvalidateEventTeams();
  const [teamToAdd, setTeamToAdd] = useState('');
  const [removingTeam, setRemovingTeam] = useState<EventTeam | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const eventTeams = eventTeamsData?.teams ?? [];
  const participantIds = new Set(eventTeams.map((item) => item.team.id));
  const allTeams: Team[] = teamsData?.pages.flatMap((page) => page.teams) ?? [];
  const availableTeams = allTeams.filter(
    (team) => !participantIds.has(team.id) && team.status === 'ACTIVE',
  );
  const isFinalized = eventData?.event.status === 'FINALIZED';

  const onAdd = () => {
    if (!teamToAdd) return;
    setError(null);
    setMessage(null);
    seedTeam.mutate(
      { path: { eventId, teamId: teamToAdd } },
      {
        onSuccess: () => {
          setTeamToAdd('');
          setMessage('Team added to the event.');
          invalidateEventTeams(eventId);
        },
        onError: (mutationError: unknown) => {
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'Could not add the team.',
          );
        },
      },
    );
  };

  const onRemove = () => {
    if (!removingTeam) return;
    setError(null);
    setMessage(null);
    removeTeam.mutate(
      { path: { eventId, teamId: removingTeam.team.id } },
      {
        onSuccess: () => {
          setRemovingTeam(null);
          setMessage(`${removingTeam.team.name} removed from the event.`);
          invalidateEventTeams(eventId);
        },
        onError: (mutationError: unknown) => {
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'Could not remove the team.',
          );
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Add a team</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-muted-foreground text-sm">
              {isFinalized
                ? 'This event is finalized; its participant list is locked.'
                : 'Teams added here become CONFIRMED participants and are eligible for schedule generation.'}
            </p>
            <Select
              value={teamToAdd}
              onValueChange={setTeamToAdd}
              disabled={isFinalized || availableTeams.length === 0}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a team to add" />
              </SelectTrigger>
              <SelectContent>
                {availableTeams.map((team) => (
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
          <Button
            type="button"
            onClick={onAdd}
            disabled={isFinalized || !teamToAdd || seedTeam.isPending}
          >
            <Plus />
            {seedTeam.isPending ? 'Adding…' : 'Add team'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Event teams</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : isError ? (
            <p className="text-destructive text-sm">
              Could not load the event roster.
            </p>
          ) : eventTeams.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No teams assigned to this event yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Team</TableHead>
                  <TableHead>Home city</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eventTeams.map((item) => (
                  <TableRow key={item.team.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <TeamInitialsBadge
                          name={item.team.name}
                          colors={item.team.colors}
                          className="h-7 w-7 text-[11px]"
                        />
                        <span className="font-medium">{item.team.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>{item.team.homeCity}</TableCell>
                    <TableCell>{item.participation.status}</TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        title="Remove from event"
                        onClick={() => {
                          setError(null);
                          setMessage(null);
                          setRemovingTeam(item);
                        }}
                        disabled={isFinalized || removeTeam.isPending}
                      >
                        <Trash2 />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {message !== null ? (
            <p className="text-sm text-green-700">{message}</p>
          ) : null}
          {error !== null ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog
        open={removingTeam !== null}
        onOpenChange={(open) => {
          if (!open) setRemovingTeam(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {removingTeam?.team.name} from this event?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This removes the confirmed participation. Teams with games already
              scheduled cannot be removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeTeam.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removeTeam.isPending}
              onClick={(event) => {
                event.preventDefault();
                onRemove();
              }}
            >
              {removeTeam.isPending ? 'Removing…' : 'Remove team'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export { AdminEventTeams };
