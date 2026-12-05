import { useState } from 'react';
import { Palette, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useCreateTeam,
  useGetAllTeams,
  useUpdateTeamColor,
} from '@/hooks/useEvent';
import type { Team } from '@/hooks/useEvent';
import { useQueryClient } from '@tanstack/react-query';

const DEFAULT_TEAM_COLOR = '#E4572E';

function AdminTeamsManager() {
  const {
    data,
    isLoading,
    isError,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useGetAllTeams();
  const createTeam = useCreateTeam();
  const updateTeamColor = useUpdateTeamColor();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [color, setColor] = useState(DEFAULT_TEAM_COLOR);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingColor, setEditingColor] = useState(DEFAULT_TEAM_COLOR);

  const teams = data?.pages.flatMap((page) => page.teams) ?? [];

  const invalidateTeams = () => {
    void queryClient.invalidateQueries({
      queryKey: [{ _id: 'getEventsV1Teams' }],
    });
  };

  const onCreate = () => {
    setError(null);
    setMessage(null);
    if (name.trim().length < 3 || homeCity.trim().length < 3) {
      setError('Team name and home city must be at least 3 characters.');
      return;
    }

    createTeam.mutate(
      {
        body: {
          name: name.trim(),
          homeCity: homeCity.trim(),
          color,
        } as Team,
      },
      {
        onSuccess: () => {
          setName('');
          setHomeCity('');
          setColor(DEFAULT_TEAM_COLOR);
          setMessage('Team created.');
          invalidateTeams();
        },
        onError: (mutationError: unknown) => {
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'Could not create the team.',
          );
        },
      },
    );
  };

  const onSaveColor = (team: Team) => {
    setError(null);
    setMessage(null);
    updateTeamColor.mutate(
      {
        path: { teamId: team.id },
        body: { color: editingColor, version: team.version },
      },
      {
        onSuccess: () => {
          setEditingTeamId(null);
          setMessage(`Updated ${team.name}'s color.`);
          invalidateTeams();
        },
        onError: (mutationError: unknown) => {
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'Could not update the team color.',
          );
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-primary flex items-center gap-2">
            <Palette className="h-5 w-5" />
            Create a team
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
          <div className="space-y-2">
            <Label htmlFor="team-name">Team name</Label>
            <Input
              id="team-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Boston Renegades"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-city">Home city</Label>
            <Input
              id="team-city"
              value={homeCity}
              onChange={(event) => setHomeCity(event.target.value)}
              placeholder="Boston, USA"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-color">Color</Label>
            <Input
              id="team-color"
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="w-16 p-1"
            />
          </div>
          <Button
            type="button"
            onClick={onCreate}
            disabled={createTeam.isPending}
          >
            <Plus />
            {createTeam.isPending ? 'Creating…' : 'Create team'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-primary">Teams</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : isError ? (
            <p className="text-destructive text-sm">
              Could not load teams. Refresh and try again.
            </p>
          ) : teams.length === 0 ? (
            <p>No teams yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Color</TableHead>
                  <TableHead>Team</TableHead>
                  <TableHead>Home city</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teams.map((team) => (
                  <TableRow key={team.id}>
                    <TableCell>
                      <span
                        className="border-border inline-block h-6 w-6 rounded-full border"
                        style={{ backgroundColor: team.color ?? '#CBD5E1' }}
                        title={team.color ?? 'No color set'}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{team.name}</TableCell>
                    <TableCell>{team.homeCity}</TableCell>
                    <TableCell>
                      {editingTeamId === team.id ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="color"
                            value={editingColor}
                            onChange={(event) =>
                              setEditingColor(event.target.value)
                            }
                            className="w-14 p-1"
                          />
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => onSaveColor(team)}
                            disabled={updateTeamColor.isPending}
                          >
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingTeamId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingTeamId(team.id);
                            setEditingColor(team.color ?? DEFAULT_TEAM_COLOR);
                            setError(null);
                            setMessage(null);
                          }}
                        >
                          <Palette />
                          Edit color
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {hasNextPage ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchNextPage()}
              disabled={isFetchingNextPage}
            >
              {isFetchingNextPage ? 'Loading…' : 'Load more teams'}
            </Button>
          ) : null}
          {message !== null ? (
            <p className="text-sm text-green-700">{message}</p>
          ) : null}
          {error !== null ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}

export { AdminTeamsManager };
