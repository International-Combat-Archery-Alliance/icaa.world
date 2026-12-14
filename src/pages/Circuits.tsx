import React from 'react';
import { useTitle } from 'react-use';
import { DateTime } from 'luxon';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useGetCircuits,
  type Circuit,
  type CircuitStatus,
} from '@/hooks/useCircuits';

export default function Circuits() {
  useTitle('Circuits - ICAA');

  const { data, isLoading, isError, refetch } = useGetCircuits();

  return (
    <div className="px-4 py-4">
      {isError ? (
        <ErrorMessage
          mainMessage="Error Loading Circuits"
          subMessage="Failed to load circuits. Please try again later."
          refetch={refetch}
        />
      ) : isLoading ? (
        <CardGrid>
          {Array.from({ length: 6 }).map((_, i) => (
            <CircuitCardSkeleton key={i} />
          ))}
        </CardGrid>
      ) : data === undefined || data.circuits.length === 0 ? (
        <div className="p-8 text-center">
          <h3 className="mb-2 text-lg font-semibold">No circuits yet</h3>
          <p className="text-muted-foreground">
            We don&apos;t have any circuits to show right now, please check back
            later!
          </p>
        </div>
      ) : (
        <CardGrid>
          {data.circuits.map((circuit) => (
            <CircuitCard key={circuit.id} circuit={circuit} />
          ))}
        </CardGrid>
      )}
    </div>
  );
}

const STATUS_LABELS: Record<CircuitStatus, string> = {
  PLANNED: 'Planned',
  ACTIVE: 'Active',
  COMPLETED: 'Completed',
};

const STATUS_BADGE_VARIANTS: Record<
  CircuitStatus,
  React.ComponentProps<typeof Badge>['variant']
> = {
  PLANNED: 'outline',
  ACTIVE: 'default',
  COMPLETED: 'secondary',
};

// Circuit dates are calendar dates stored as ISO date-times; format in UTC so
// they don't shift to the previous day in western time zones.
function formatCircuitDateRange(circuit: Circuit): string {
  const start = DateTime.fromISO(circuit.startDate, { zone: 'utc' });
  const end = DateTime.fromISO(circuit.endDate, { zone: 'utc' });

  return `${start.toLocaleString(DateTime.DATE_MED)} – ${end.toLocaleString(
    DateTime.DATE_MED,
  )}`;
}

function CardGrid({ children }: { children: React.ReactNode[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {children}
    </div>
  );
}

function CircuitCard({ circuit }: { circuit: Circuit }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-primary leading-tight text-balance">
            {circuit.name}
          </CardTitle>
          <Badge variant={STATUS_BADGE_VARIANTS[circuit.status]}>
            {STATUS_LABELS[circuit.status]}
          </Badge>
        </div>
        {circuit.description ? (
          <CardDescription>{circuit.description}</CardDescription>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          {formatCircuitDateRange(circuit)}
        </p>
        <Button variant="secondary" asChild className="mt-auto">
          <Link to={`/circuits/${circuit.id}`}>View Circuit</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function CircuitCardSkeleton() {
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="w-full">
            <Skeleton className="h-6 w-3/4" />
          </CardTitle>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <CardDescription>
          <div className="flex flex-col gap-1">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-auto h-9 w-full" />
      </CardContent>
    </Card>
  );
}

function ErrorMessage({
  mainMessage,
  subMessage,
  refetch,
}: {
  mainMessage: string;
  subMessage: string;
  refetch: () => void;
}) {
  return (
    <div className="p-8 text-center">
      <h3 className="mb-2 text-lg font-semibold text-red-600">{mainMessage}</h3>
      <p className="mb-4 text-gray-600">{subMessage}</p>
      <Button onClick={() => refetch()}>Retry</Button>
    </div>
  );
}
