import { useTitle } from 'react-use';
import { DateTime } from 'luxon';
import { Link, useParams } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { AssetImage } from '@/components/AssetImage';
import { CircuitStandingsCard } from '@/components/CircuitStandingsCard';
import { LiveBadge } from '@/components/LiveBadge';
import { PdfEmbed } from '@/components/PdfEmbed';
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
} from '@/hooks/useCircuits';
import type { Event } from '@/hooks/useEvent';
import { buildPdfEmbedData, parseSafeHttpUrl } from '@/lib/embedUtils';
import { eventDisplayState } from '@/lib/eventState';
import { formatMoney } from '@/lib/money';
import { registrationWindow } from '@/lib/registrationWindow';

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
  const logo = circuit.imageName;
  // Temporary: cast until `bun run codegen` types `Circuit.rulesDocLink`.
  const rulesDocLink = (circuit as Circuit & { rulesDocLink?: string })
    .rulesDocLink;
  const rulesDocUrl = rulesDocLink ? parseSafeHttpUrl(rulesDocLink) : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex min-w-0 items-center gap-4">
            {logo ? (
              <AssetImage
                src={logo}
                alt={`${circuit.name} logo`}
                imageWidth={320}
                imageFit="scale-down"
                className="h-20 w-20 shrink-0 rounded object-contain sm:h-24 sm:w-24"
              />
            ) : null}
            <CardTitle className="text-primary text-2xl leading-tight text-balance">
              {circuit.name}
            </CardTitle>
          </div>
          <CardDescription>{formatCircuitDateRange(circuit)}</CardDescription>
        </CardHeader>
        {circuit.description ? (
          <CardContent>
            <p>{circuit.description}</p>
          </CardContent>
        ) : null}
      </Card>

      <CircuitStandingsCard
        standings={standings}
        memberEvents={events}
        isLoading={standingsLoading}
        isError={standingsError}
      />

      <section className="space-y-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-primary text-lg font-semibold">Circuit Events</h2>
          <span className="text-muted-foreground text-sm">
            ({events.length})
          </span>
        </div>
        {events.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No events in this circuit yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <CircuitEventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>

      {rulesDocUrl ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-primary">Rules</CardTitle>
          </CardHeader>
          <CardContent>
            <PdfEmbed
              src={buildPdfEmbedData(rulesDocUrl.href).embed}
              title="Circuit Rules"
              className="h-[50vh]"
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function CircuitEventCard({ event }: { event: Event }) {
  const date = DateTime.fromISO(event.startTime, { zone: event.timeZone });
  const state = eventDisplayState(event);
  const window = registrationWindow(event);
  const openRegDate = event.registrationOpenTime
    ? DateTime.fromISO(event.registrationOpenTime, { zone: event.timeZone })
    : null;
  const byIndividualOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByIndividual',
  );
  const byTeamOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByTeam',
  );

  return (
    <div className="hover:bg-accent/50 relative flex flex-col gap-2 rounded-md border p-3 transition-colors">
      <div className="flex items-center gap-3">
        {event.imageName ? (
          <AssetImage
            src={event.imageName}
            alt={`${event.name} logo`}
            imageWidth={128}
            imageFit="scale-down"
            className="h-10 w-10 shrink-0 rounded object-contain"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <Link
            to={`/events/${event.id}/event-details`}
            className="focus-visible:ring-ring/50 min-w-0 rounded-sm font-medium break-words after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:ring-[3px] focus-visible:outline-none"
          >
            {event.name}
          </Link>
          {window !== 'not-open' ? (
            <div className="text-muted-foreground text-xs">
              {date.toLocaleString(DateTime.DATE_MED)}
            </div>
          ) : null}
        </div>
        {state === 'live' ? (
          <LiveBadge className="shrink-0 text-[10px]" />
        ) : null}
      </div>
      {state === 'results' ? (
        <div className="border-t pt-2">
          <Button
            asChild
            size="sm"
            variant="secondary"
            className="relative z-10"
          >
            <Link to={`/events/${event.id}/event-details`}>View Results</Link>
          </Button>
        </div>
      ) : state === 'upcoming' &&
        window === 'open' &&
        (byIndividualOpt !== undefined || byTeamOpt !== undefined) ? (
        <div className="flex flex-wrap gap-2 border-t pt-2">
          {byIndividualOpt !== undefined ? (
            <Button asChild size="sm" className="relative z-10">
              <Link to={`/events/${event.id}/register-free-agent`}>
                Free Agent Sign Up ({formatMoney(byIndividualOpt.price)})
              </Link>
            </Button>
          ) : null}
          {byTeamOpt !== undefined ? (
            <Button asChild size="sm" className="relative z-10">
              <Link to={`/events/${event.id}/register-team`}>
                Team Sign Up ({formatMoney(byTeamOpt.price)})
              </Link>
            </Button>
          ) : null}
        </div>
      ) : state === 'upcoming' && window === 'not-open' && openRegDate ? (
        <div className="text-muted-foreground border-t pt-2 text-sm">
          Registration opens {openRegDate.toLocaleString(DateTime.DATE_HUGE)}
        </div>
      ) : null}
    </div>
  );
}

function CircuitDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start gap-4">
            <Skeleton className="h-20 w-20 shrink-0 rounded sm:h-24 sm:w-24" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-4 w-1/3" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-4 w-full" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-40" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>

      <section className="space-y-3">
        <Skeleton className="h-6 w-32" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="flex items-center gap-3 rounded-md border p-3"
            >
              <Skeleton className="h-10 w-10 shrink-0 rounded" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </div>
              <Skeleton className="h-5 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
