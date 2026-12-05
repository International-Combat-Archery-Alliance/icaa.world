import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Palette, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useCreateTeam, useGetAllTeams, useUpdateTeam } from '@/hooks/useEvent';
import type { Team } from '@/hooks/useEvent';
import { teamColorBackground } from '@/lib/teamColors';

const DEFAULT_PRIMARY_COLOR = '#E4572E';
const DEFAULT_SECONDARY_COLOR = '#1D3557';
const DEFAULT_TERTIARY_COLOR = '#F3C969';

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
  const updateTeam = useUpdateTeam();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [primaryColor, setPrimaryColor] = useState(DEFAULT_PRIMARY_COLOR);
  const [secondaryColor, setSecondaryColor] = useState(DEFAULT_SECONDARY_COLOR);
  const [tertiaryColor, setTertiaryColor] = useState(DEFAULT_TERTIARY_COLOR);
  const [useSecondary, setUseSecondary] = useState(false);
  const [useTertiary, setUseTertiary] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [editName, setEditName] = useState('');
  const [editHomeCity, setEditHomeCity] = useState('');
  const [editPrimaryColor, setEditPrimaryColor] = useState(
    DEFAULT_PRIMARY_COLOR,
  );
  const [editSecondaryColor, setEditSecondaryColor] = useState(
    DEFAULT_SECONDARY_COLOR,
  );
  const [editTertiaryColor, setEditTertiaryColor] = useState(
    DEFAULT_TERTIARY_COLOR,
  );
  const [editUseSecondary, setEditUseSecondary] = useState(false);
  const [editUseTertiary, setEditUseTertiary] = useState(false);

  const teams = data?.pages.flatMap((page) => page.teams) ?? [];

  const invalidateTeams = () => {
    void queryClient.invalidateQueries({
      queryKey: [{ _id: 'getEventsV1Teams' }],
    });
  };

  const colorsFromState = (
    primary: string,
    secondary: string,
    tertiary: string,
    useSecond: boolean,
    useThird: boolean,
  ) => {
    const colors = [primary];
    if (useSecond) {
      colors.push(secondary);
      if (useThird) colors.push(tertiary);
    }
    return colors;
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
          colors: colorsFromState(
            primaryColor,
            secondaryColor,
            tertiaryColor,
            useSecondary,
            useTertiary,
          ),
        } as Team,
      },
      {
        onSuccess: () => {
          setName('');
          setHomeCity('');
          setPrimaryColor(DEFAULT_PRIMARY_COLOR);
          setSecondaryColor(DEFAULT_SECONDARY_COLOR);
          setTertiaryColor(DEFAULT_TERTIARY_COLOR);
          setUseSecondary(false);
          setUseTertiary(false);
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

  const beginEdit = (team: Team) => {
    setEditingTeam(team);
    setEditName(team.name);
    setEditHomeCity(team.homeCity);
    setEditPrimaryColor(team.colors?.[0] ?? DEFAULT_PRIMARY_COLOR);
    setEditSecondaryColor(team.colors?.[1] ?? DEFAULT_SECONDARY_COLOR);
    setEditTertiaryColor(team.colors?.[2] ?? DEFAULT_TERTIARY_COLOR);
    setEditUseSecondary((team.colors?.length ?? 0) > 1);
    setEditUseTertiary((team.colors?.length ?? 0) > 2);
    setError(null);
    setMessage(null);
  };

  const onSaveEdit = () => {
    if (!editingTeam) return;
    setError(null);
    setMessage(null);
    if (editName.trim().length < 3 || editHomeCity.trim().length < 3) {
      setError('Team name and home city must be at least 3 characters.');
      return;
    }

    updateTeam.mutate(
      {
        path: { teamId: editingTeam.id },
        body: {
          name: editName.trim(),
          homeCity: editHomeCity.trim(),
          colors: colorsFromState(
            editPrimaryColor,
            editSecondaryColor,
            editTertiaryColor,
            editUseSecondary,
            editUseTertiary,
          ),
          version: editingTeam.version,
        },
      },
      {
        onSuccess: () => {
          setEditingTeam(null);
          setMessage('Team updated.');
          invalidateTeams();
        },
        onError: (mutationError: unknown) => {
          setError(
            mutationError instanceof Error
              ? mutationError.message
              : 'Could not update the team.',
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
        <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto_auto_auto] xl:items-end">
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
            <Label htmlFor="team-primary-color">Primary color</Label>
            <Input
              id="team-primary-color"
              type="color"
              value={primaryColor}
              onChange={(event) => setPrimaryColor(event.target.value)}
              className="w-16 p-1"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-secondary-color">Secondary</Label>
            <div className="flex items-center gap-2">
              <Input
                id="team-secondary-color"
                type="color"
                value={secondaryColor}
                onChange={(event) => setSecondaryColor(event.target.value)}
                disabled={!useSecondary}
                className="w-16 p-1"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={useSecondary}
                  onChange={(event) => {
                    setUseSecondary(event.target.checked);
                    if (!event.target.checked) setUseTertiary(false);
                  }}
                />
                Use
              </label>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="team-tertiary-color">Tertiary</Label>
            <div className="flex items-center gap-2">
              <Input
                id="team-tertiary-color"
                type="color"
                value={tertiaryColor}
                onChange={(event) => setTertiaryColor(event.target.value)}
                disabled={!useTertiary}
                className="w-16 p-1"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={useTertiary}
                  disabled={!useSecondary}
                  onChange={(event) => setUseTertiary(event.target.checked)}
                />
                Use
              </label>
            </div>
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
                  <TableHead className="w-20">Color</TableHead>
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
                        className="border-border inline-block h-6 w-10 rounded-md border"
                        style={{
                          background: teamColorBackground(team.colors),
                        }}
                        title={team.colors?.join(', ') ?? 'No colors set'}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{team.name}</TableCell>
                    <TableCell>{team.homeCity}</TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => beginEdit(team)}
                      >
                        <Palette />
                        Edit team
                      </Button>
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

      <Dialog
        open={editingTeam !== null}
        onOpenChange={(open) => {
          if (!open) setEditingTeam(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit team</DialogTitle>
            <DialogDescription>
              Update the team name, home city, or colors.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-team-name">Team name</Label>
              <Input
                id="edit-team-name"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-team-city">Home city</Label>
              <Input
                id="edit-team-city"
                value={editHomeCity}
                onChange={(event) => setEditHomeCity(event.target.value)}
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-team-primary">Primary color</Label>
                <Input
                  id="edit-team-primary"
                  type="color"
                  value={editPrimaryColor}
                  onChange={(event) => setEditPrimaryColor(event.target.value)}
                  className="w-full p-1"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-team-secondary">Secondary</Label>
                <Input
                  id="edit-team-secondary"
                  type="color"
                  value={editSecondaryColor}
                  onChange={(event) =>
                    setEditSecondaryColor(event.target.value)
                  }
                  disabled={!editUseSecondary}
                  className="w-full p-1"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-team-tertiary">Tertiary</Label>
                <Input
                  id="edit-team-tertiary"
                  type="color"
                  value={editTertiaryColor}
                  onChange={(event) => setEditTertiaryColor(event.target.value)}
                  disabled={!editUseTertiary}
                  className="w-full p-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editUseSecondary}
                  onChange={(event) => {
                    setEditUseSecondary(event.target.checked);
                    if (!event.target.checked) setEditUseTertiary(false);
                  }}
                />
                Use a secondary color / gradient
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editUseTertiary}
                  disabled={!editUseSecondary}
                  onChange={(event) => setEditUseTertiary(event.target.checked)}
                />
                Use a third color
              </label>
            </div>
          </div>
          {error !== null ? (
            <p className="text-destructive text-sm">{error}</p>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingTeam(null)}
              disabled={updateTeam.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={onSaveEdit}
              disabled={updateTeam.isPending}
            >
              {updateTeam.isPending ? 'Saving…' : 'Save team'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export { AdminTeamsManager };
