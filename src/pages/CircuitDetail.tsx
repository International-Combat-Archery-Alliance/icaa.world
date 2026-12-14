import React from 'react';
import { useTitle } from 'react-use';
import { DateTime } from 'luxon';
import { Link, useParams } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { AssetImage } from '@/components/AssetImage';
import { CircuitStandingsCard } from '@/components/CircuitStandingsCard';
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
  useGetCircuit,
  useGetCircuitStandings,
  type Circuit,
  type CircuitStanding,
  type CircuitStatus,
} from '@/hooks/useCircuits';
import { circuitImageName } from '@/lib/circuitLogo';

export default function CircuitDetail() {
  useTitle('Circuit - ICAA');

  const { circuitId } = useParams();
  const circuitQuery = useGetCircuit(circuitId);
  const standingsQuery = useGetCircuitStandings(circuitId);

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-6 xl:px-8">
      <div className="mb-4">
        <BackButton to="/events">Back to Events</BackButton>
      </div>
      {circuitQuery.isLoading ? (
        <CircuitDetailSkeleton />
      ) : circuitQuery.data === undefined ? (
        <div className="p-8 text-center">
          <h3 className="mb-2 text-lg font-semibold text-red-600">
            {circuitQuery.isError
              ? 'Error Loading Circuit'
              : 'Circuit not found'}
          </h3>
          <p className="text-muted-foreground mb-4">
            {circuitQuery.isError
              ? 'Failed to load this circuit. Please try again later.'
              : "We couldn't find that circuit."}
          </p>
          {circuitQuery.isError ? (
            <Button onClick={() => void circuitQuery.refetch()}>Retry</Button>
          ) : null}
        </div>
      ) : (
        <CircuitContent
          circuit={circuitQuery.data.circuit}
          standings={standingsQuery.data?.standings}
          standingsLoading={standingsQuery.isLoading}
          standingsError={standingsQuery.isError}
        />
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

interface CircuitContentProps {
  circuit: Circuit;
  standings: CircuitStanding[] | undefined;
  standingsLoading: boolean;
  standingsError: boolean;
}

function CircuitContent({
  circuit,
  standings,
  standingsLoading,
  standingsError,
}: CircuitContentProps) {
  const events = circuit.events ?? [];
  const logo = circuitImageName(circuit);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-4">
              {logo ? (
                <AssetImage
                  src={logo}
                  alt={`${circuit.name} logo`}
                  imageWidth={320}
                  imageFit="scale-down"
                  className="h-16 w-16 shrink-0 rounded object-contain"
                />
              ) : null}
              <CardTitle className="text-primary text-2xl leading-tight text-balance">
                {circuit.name}
              </CardTitle>
            </div>
            <Badge variant={STATUS_BADGE_VARIANTS[circuit.status]}>
              {STATUS_LABELS[circuit.status]}
            </Badge>
          </div>
          <CardDescription>{formatCircuitDateRange(circuit)}</CardDescription>
        </CardHeader>
        {circuit.description ? (
          <CardContent>
            <p>{circuit.description}</p>
          </CardContent>
        ) : null}
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="self-start">
          <CardHeader>
            <CardTitle className="text-primary">Events</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No events in this circuit yet.
              </p>
            ) : (
              <div className="divide-y">
                {events.map((event) => (
                  <Link
                    key={event.id}
                    to={`/events/${event.id}/event-details`}
                    className="hover:bg-accent/50 flex items-center justify-between gap-3 px-2 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {event.name}
                    </span>
                    <span className="text-muted-foreground shrink-0 text-sm">
                      {DateTime.fromISO(event.startTime, {
                        zone: event.timeZone,
                      }).toLocaleString(DateTime.DATE_MED)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <CircuitStandingsCard
          standings={standings}
          isLoading={standingsLoading}
          isError={standingsError}
        />
      </div>
    </div>
  );
}

function CircuitDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-full" />
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {[0, 1].map((section) => (
          <Card key={section}>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-32 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
