import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { AdminCircuitForm } from '@/components/AdminCircuitForm';
import { AdminCircuitMembers } from '@/components/AdminCircuitMembers';
import { useGetCircuit, useGetCircuits } from '@/hooks/useCircuits';

function SelectCircuit({
  circuitId,
  onCircuitIdChange,
}: {
  circuitId: string | undefined;
  onCircuitIdChange: (value: string) => void;
}) {
  const { data, isLoading } = useGetCircuits();

  if (isLoading) {
    return <Skeleton className="h-9 w-[220px]" />;
  }

  return (
    <Select value={circuitId ?? ''} onValueChange={onCircuitIdChange}>
      <SelectTrigger className="w-[220px] bg-white">
        <SelectValue placeholder="Select a Circuit" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {data?.circuits.map((circuit) => (
            <SelectItem key={circuit.id} value={circuit.id}>
              {circuit.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export function AdminCircuitConsole({
  circuitId,
  setCircuitId,
}: {
  circuitId: string | undefined;
  setCircuitId: (value: string) => void;
}) {
  const { data, isLoading } = useGetCircuit(circuitId);
  const [creating, setCreating] = useState(false);

  const circuit = data?.circuit;
  const showCreateForm = creating || !circuitId;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>Circuits</CardTitle>
          <CardDescription>
            Group events into a season-long series scored with one points table.
          </CardDescription>
        </div>
        {circuitId && (
          <Button
            variant="outline"
            onClick={() => setCreating((current) => !current)}
          >
            {creating ? 'Cancel' : 'Create Circuit'}
          </Button>
        )}
      </CardHeader>
      <CardContent className="grid gap-6">
        <SelectCircuit
          circuitId={circuitId}
          onCircuitIdChange={(value) => {
            setCreating(false);
            setCircuitId(value);
          }}
        />

        {showCreateForm ? (
          <>
            {!circuitId && (
              <p className="text-muted-foreground text-sm">
                Select a circuit to edit it, or create a new one below.
              </p>
            )}
            <AdminCircuitForm
              mode="create"
              onSuccess={(created) => {
                setCreating(false);
                setCircuitId(created.id);
              }}
            />
          </>
        ) : isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : circuit ? (
          <>
            <AdminCircuitForm
              key={`edit:${circuit.id}`}
              mode="edit"
              circuit={circuit}
            />
            <AdminCircuitMembers
              key={`members:${circuit.id}`}
              circuitId={circuit.id}
            />
          </>
        ) : (
          <p className="text-muted-foreground text-sm">
            Could not load the selected circuit.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
