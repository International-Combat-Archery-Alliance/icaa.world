import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import type { PatchEventsV1IdError } from '@/api/events';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useGetCircuit, useInvalidateCircuits } from '@/hooks/useCircuits';
import {
  useGetEvents,
  useUpdateEvent,
  writableEventOf,
  type Event,
} from '@/hooks/useEvent';
import {
  circuitPointsRowsToRecord,
  circuitPointsToRows,
  type CircuitPointsRow,
} from '@/lib/circuitPoints';

type MemberChange = Pick<Event, 'circuitId' | 'circuitPointsOverride'>;

interface CircuitMemberRowProps {
  event: Event;
  disabled: boolean;
  onRemove: () => void;
  onSaveOverride: (rows: CircuitPointsRow[]) => void;
  onClearOverride: () => void;
}

function CircuitMemberRow({
  event,
  disabled,
  onRemove,
  onSaveOverride,
  onClearOverride,
}: CircuitMemberRowProps) {
  const [rows, setRows] = useState<CircuitPointsRow[]>(() =>
    circuitPointsToRows(event.circuitPointsOverride),
  );

  const hasOverride = event.circuitPointsOverride !== undefined;
  const rowsAreValid = rows.every(
    (row) =>
      Number.isInteger(row.placement) &&
      row.placement >= 1 &&
      Number.isInteger(row.points) &&
      row.points >= 0,
  );

  const nextPlacement =
    rows.reduce((max, row) => Math.max(max, row.placement), 0) + 1;

  const updateRow = (index: number, change: Partial<CircuitPointsRow>) => {
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, ...change } : row)),
    );
  };

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{event.name}</span>
            <Badge variant={hasOverride ? 'secondary' : 'outline'}>
              {hasOverride ? 'Custom points' : 'Default points'}
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {new Date(event.startTime).toLocaleDateString()}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>

      <div className="space-y-2">
        {rows.length === 0 && (
          <p className="text-muted-foreground text-sm">
            No override. This event uses the circuit&apos;s default points.
          </p>
        )}
        {rows.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input
              type="number"
              min={1}
              aria-label={`Placement for ${event.name} override row ${index + 1}`}
              value={row.placement}
              className="bg-white"
              onChange={(changeEvent) =>
                updateRow(index, {
                  placement: Number(changeEvent.target.value),
                })
              }
            />
            <Input
              type="number"
              min={0}
              aria-label={`Points for ${event.name} override row ${index + 1}`}
              value={row.points}
              className="bg-white"
              onChange={(changeEvent) =>
                updateRow(index, { points: Number(changeEvent.target.value) })
              }
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Remove override row ${index + 1}`}
              onClick={() =>
                setRows((current) => current.filter((_, i) => i !== index))
              }
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setRows((current) => [
                ...current,
                { placement: nextPlacement, points: 0 },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            Add placement
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={disabled || rows.length === 0 || !rowsAreValid}
            onClick={() => onSaveOverride(rows)}
          >
            Save override
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || !hasOverride}
            onClick={onClearOverride}
          >
            Clear override
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AdminCircuitMembers({ circuitId }: { circuitId: string }) {
  const { data, isLoading } = useGetCircuit(circuitId);
  const { data: eventsData, isLoading: eventsAreLoading } = useGetEvents();
  const updateEvent = useUpdateEvent();
  const invalidateCircuits = useInvalidateCircuits();
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const patchMember = (event: Event, change: MemberChange) => {
    setErrorMessage(null);
    updateEvent.mutate(
      {
        path: { id: event.id },
        body: { ...writableEventOf(event), ...change },
      },
      {
        onSuccess: () => {
          invalidateCircuits();
          // The event list and detail caches now carry a stale circuitId or
          // override; the generic event form preserves both when it saves.
          void queryClient.invalidateQueries({
            queryKey: [{ _id: 'getEventsV1' }],
          });
          void queryClient.invalidateQueries({
            queryKey: [{ _id: 'getEventsV1Id' }],
          });
        },
        onError: (error: PatchEventsV1IdError) =>
          setErrorMessage(error.message),
      },
    );
  };

  if (isLoading) {
    return <Skeleton className="h-32 w-full" />;
  }

  const circuit = data?.circuit;
  if (!circuit) {
    return (
      <p className="text-muted-foreground text-sm">
        Could not load the circuit&apos;s member events.
      </p>
    );
  }

  const members = circuit.events ?? [];
  const memberIds = new Set(members.map((event) => event.id));
  const availableEvents =
    eventsData?.pages
      .flatMap((page) => page.data)
      .filter((event) => !memberIds.has(event.id)) ?? [];

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Member events</h3>
          <p className="text-muted-foreground text-sm">
            Events whose results count toward this circuit&apos;s standings.
          </p>
        </div>
        <Select
          value=""
          disabled={updateEvent.isPending || eventsAreLoading}
          onValueChange={(eventId) => {
            const event = availableEvents.find((value) => value.id === eventId);
            if (event) {
              patchMember(event, { circuitId });
            }
          }}
        >
          <SelectTrigger className="w-[220px] bg-white">
            <SelectValue
              placeholder={
                availableEvents.length === 0
                  ? 'All events added'
                  : 'Add an event'
              }
            />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {availableEvents.map((event) => (
                <SelectItem key={event.id} value={event.id}>
                  {event.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      {errorMessage && (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage}
        </p>
      )}

      {members.length === 0 && (
        <p className="text-muted-foreground text-sm">No events yet.</p>
      )}

      <div className="space-y-3">
        {members.map((event) => (
          <CircuitMemberRow
            key={`${event.id}:${JSON.stringify(event.circuitPointsOverride ?? null)}`}
            event={event}
            disabled={updateEvent.isPending}
            onRemove={() => patchMember(event, { circuitId: null })}
            onSaveOverride={(rows) =>
              patchMember(event, {
                circuitPointsOverride: circuitPointsRowsToRecord(rows),
              })
            }
            // An empty override is sent as `undefined` so JSON omits it; the
            // event schema rejects `null` but treats an omitted override as
            // cleared.
            onClearOverride={() =>
              patchMember(event, { circuitPointsOverride: undefined })
            }
          />
        ))}
      </div>
    </div>
  );
}
