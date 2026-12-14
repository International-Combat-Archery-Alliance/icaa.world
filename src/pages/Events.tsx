import type { ComponentProps, ReactNode } from 'react';
import { AssetImage } from '@/components/AssetImage';
import { useGetEvents, type Event } from '@/hooks/useEvent';
import {
  useGetCircuits,
  type Circuit,
  type CircuitStatus,
} from '@/hooks/useCircuits';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DateTime } from 'luxon';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from 'react-router-dom';
import { formatMoney } from '@/lib/money';
import { cn } from '@/lib/utils';

export default function Events() {
  const eventsQuery = useGetEvents();
  const circuitsQuery = useGetCircuits();

  const events = eventsQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const circuits = circuitsQuery.data?.circuits ?? [];

  const refetch = () => {
    void eventsQuery.refetch();
    void circuitsQuery.refetch();
  };

  if (eventsQuery.error) {
    return (
      <div className="px-4 py-4">
        <ErrorMessage
          mainMessage="Error Loading Events"
          subMessage="Failed to load events. Please try again later."
          refetch={refetch}
        />
      </div>
    );
  }

  return (
    <div className="px-4 py-4">
      {circuitsQuery.error ? (
        <p className="text-muted-foreground mb-4 text-sm">
          Circuits could not be loaded, so only standalone events are shown.
        </p>
      ) : null}
      <EventContent
        events={events}
        circuits={circuits}
        isFetching={eventsQuery.isPending || circuitsQuery.isPending}
        refetch={refetch}
      />
    </div>
  );
}

function CardGrid({ children }: { children: ReactNode[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {children}
    </div>
  );
}

interface EventContentProps {
  events: Event[];
  circuits: Circuit[];
  isFetching: boolean;
  refetch: () => void;
}

function EventContent({
  events,
  circuits,
  isFetching,
  refetch,
}: EventContentProps) {
  if (isFetching) {
    return (
      <CardGrid>
        {Array.from({ length: 6 }).map((_, i) => (
          <EventCardSkeleton key={i} />
        ))}
      </CardGrid>
    );
  }

  if (events.length === 0 && circuits.length === 0) {
    return (
      <ErrorMessage
        mainMessage="No events found!"
        subMessage="We don't have any events to sign up for right now, please check back later!"
        refetch={refetch}
      />
    );
  }

  const entries = buildTimeline(events, circuits).sort(
    (a, b) => entryStartMillis(a) - entryStartMillis(b),
  );
  const current = entries.filter((entry) => !entryHasEnded(entry));
  const past = entries.filter(entryHasEnded).reverse();

  return (
    <div className="space-y-8">
      {current.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-primary text-2xl font-semibold">
            Current Events
          </h2>
          <Timeline entries={current} />
        </section>
      ) : (
        <p className="text-muted-foreground text-sm">
          No current events scheduled.
        </p>
      )}

      {past.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-primary text-2xl font-semibold">Past Events</h2>
          <Timeline entries={past} />
        </section>
      ) : null}
    </div>
  );
}

/**
 * A circuit and its member events, or a single event outside any circuit.
 */
type TimelineEntry =
  | { kind: 'circuit'; circuit: Circuit; events: Event[] }
  | { kind: 'event'; event: Event };

/**
 * Consecutive events are rendered together in a card grid; a circuit is
 * rendered as a full-width card between them.
 */
type TimelineBlock =
  | { kind: 'events'; key: string; events: Event[] }
  | { kind: 'circuit'; key: string; circuit: Circuit; events: Event[] };

// The circuit list endpoint does not populate `circuit.events`, so circuits
// are rehydrated by grouping the events that reference them.
function buildTimeline(events: Event[], circuits: Circuit[]): TimelineEntry[] {
  const eventsByCircuitId = new Map<string, Event[]>();
  const standalone: Event[] = [];

  for (const event of events) {
    if (event.circuitId == null) {
      standalone.push(event);
    } else {
      const members = eventsByCircuitId.get(event.circuitId) ?? [];
      members.push(event);
      eventsByCircuitId.set(event.circuitId, members);
    }
  }

  const entries: TimelineEntry[] = circuits.map((circuit) => {
    const members = eventsByCircuitId.get(circuit.id) ?? [];
    eventsByCircuitId.delete(circuit.id);
    return {
      kind: 'circuit',
      circuit,
      events: members.sort((a, b) => eventStartMillis(a) - eventStartMillis(b)),
    };
  });

  // Events pointing at a circuit we don't know about still get shown.
  for (const members of eventsByCircuitId.values()) {
    standalone.push(...members);
  }

  entries.push(
    ...standalone.map((event) => ({ kind: 'event' as const, event })),
  );

  return entries;
}

function eventStartMillis(event: Event): number {
  return DateTime.fromISO(event.startTime, { zone: event.timeZone }).toMillis();
}

function entryStartMillis(entry: TimelineEntry): number {
  return entry.kind === 'circuit'
    ? DateTime.fromISO(entry.circuit.startDate, { zone: 'utc' }).toMillis()
    : eventStartMillis(entry.event);
}

function entryHasEnded(entry: TimelineEntry): boolean {
  if (entry.kind === 'circuit') {
    return (
      entry.circuit.status === 'COMPLETED' ||
      DateTime.fromISO(entry.circuit.endDate, { zone: 'utc' }).endOf('day') <
        DateTime.now()
    );
  }

  return hasEndedAndClosedRegistration(entry.event);
}

function toBlocks(entries: TimelineEntry[]): TimelineBlock[] {
  const blocks: TimelineBlock[] = [];
  let run: Event[] = [];

  const flushRun = () => {
    if (run.length > 0) {
      blocks.push({ kind: 'events', key: `events-${run[0].id}`, events: run });
      run = [];
    }
  };

  for (const entry of entries) {
    if (entry.kind === 'circuit') {
      flushRun();
      blocks.push({
        kind: 'circuit',
        key: `circuit-${entry.circuit.id}`,
        circuit: entry.circuit,
        events: entry.events,
      });
    } else {
      run.push(entry.event);
    }
  }
  flushRun();

  return blocks;
}

function Timeline({ entries }: { entries: TimelineEntry[] }) {
  return (
    <div className="space-y-4">
      {toBlocks(entries).map((block) =>
        block.kind === 'circuit' ? (
          <CircuitCard
            key={block.key}
            circuit={block.circuit}
            events={block.events}
          />
        ) : (
          <CardGrid key={block.key}>
            {block.events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </CardGrid>
        ),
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
  ComponentProps<typeof Badge>['variant']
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

function CircuitCard({
  circuit,
  events,
}: {
  circuit: Circuit;
  events: Event[];
}) {
  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-primary leading-tight text-balance">
                {circuit.name}
              </CardTitle>
              <Badge variant={STATUS_BADGE_VARIANTS[circuit.status]}>
                {STATUS_LABELS[circuit.status]}
              </Badge>
            </div>
            <CardDescription>{formatCircuitDateRange(circuit)}</CardDescription>
          </div>
          <Button variant="secondary" size="sm" asChild className="self-start">
            <Link to={`/circuits/${circuit.id}`}>View Circuit Standings</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="text-muted-foreground text-sm">No events yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <CircuitEventLink key={event.id} event={event} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CircuitEventLink({ event }: { event: Event }) {
  const date = DateTime.fromISO(event.startTime, { zone: event.timeZone });

  return (
    <Link
      to={`/events/${event.id}/event-details`}
      className="hover:bg-accent/50 focus-visible:ring-ring/50 flex flex-col gap-1 rounded-md border p-3 transition-colors focus-visible:ring-[3px] focus-visible:outline-none sm:flex-row sm:items-center sm:justify-between sm:gap-3"
    >
      <span className="min-w-0 font-medium break-words">{event.name}</span>
      <span className="text-muted-foreground shrink-0 text-sm">
        {date.toLocaleString(DateTime.DATE_MED)}
      </span>
    </Link>
  );
}

function hasEndedAndClosedRegistration(event: Event): boolean {
  const now = DateTime.now();
  const endDate = DateTime.fromISO(event.endTime, { zone: event.timeZone });
  const closeRegDate = DateTime.fromISO(event.registrationCloseTime, {
    zone: event.timeZone,
  });

  return now > endDate && now > closeRegDate;
}

function EventCard({ event, className }: { event: Event; className?: string }) {
  const date = DateTime.fromISO(event.startTime, { zone: event.timeZone });
  const closeRegDate = DateTime.fromISO(event.registrationCloseTime, {
    zone: event.timeZone,
  });
  const isRegistrationClosed = DateTime.now() > closeRegDate;
  const isEventInPast =
    DateTime.now() > DateTime.fromISO(event.endTime, { zone: event.timeZone });
  const showRegistrationClosed = isRegistrationClosed && !isEventInPast;

  const byIndividualOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByIndividual',
  );
  const byTeamOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByTeam',
  );

  return (
    <Card className={cn('h-full', className)}>
      <CardHeader className="items-center text-center">
        <div className="mb-4 flex h-28 w-full items-center justify-center">
          {event.imageName ? (
            <AssetImage
              src={event.imageName}
              alt={`${event.name} logo`}
              imageWidth={320}
              imageFit="scale-down"
              className="max-h-full w-auto max-w-[140px] object-contain"
            />
          ) : null}
        </div>
        <CardTitle className="min-h-[3.5rem] leading-tight text-balance">
          {event.name}
        </CardTitle>
        <CardDescription className="min-h-[2.75rem]">
          <div>{event.location.name}</div>
          <div>
            {event.location.address.city}, {event.location.address.state}
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col">
        <div className="min-h-[3.25rem]">
          <div>{date.toLocaleString(DateTime.DATE_HUGE)}</div>
          <div>
            {date.toLocaleString({
              ...DateTime.TIME_WITH_SHORT_OFFSET,
              second: undefined,
            })}
          </div>
        </div>
        <Button variant="secondary" asChild className="mt-2">
          <Link to={`/events/${event.id}/event-details`}>
            {isEventInPast && isRegistrationClosed
              ? 'View Results'
              : 'Event Details'}
          </Link>
        </Button>
      </CardContent>
      {!isEventInPast || !isRegistrationClosed ? (
        <CardFooter className="mt-auto flex flex-col items-stretch gap-2">
          {showRegistrationClosed ? (
            <p className="text-destructive pt-2 text-center font-semibold">
              Registration has closed
            </p>
          ) : (
            <>
              {byIndividualOpt !== undefined ? (
                <Button asChild>
                  <Link to={`/events/${event.id}/register-free-agent`}>
                    Free Agent Sign Up ({formatMoney(byIndividualOpt.price)})
                  </Link>
                </Button>
              ) : null}
              {byTeamOpt !== undefined ? (
                <Button asChild>
                  <Link to={`/events/${event.id}/register-team`}>
                    Team Sign Up ({formatMoney(byTeamOpt.price)})
                  </Link>
                </Button>
              ) : null}
              <p className="text-muted-foreground pt-2 text-center text-sm">
                Registration Closes:{' '}
                {closeRegDate.toLocaleString(DateTime.DATE_HUGE)}
              </p>
            </>
          )}
        </CardFooter>
      ) : null}
    </Card>
  );
}

function EventCardSkeleton() {
  return (
    <Card className="h-full">
      <CardHeader className="items-center">
        <div className="mb-4 flex h-28 w-full items-center justify-center">
          <Skeleton className="h-24 w-24 rounded-xl" />
        </div>
        <CardTitle className="w-full">
          <Skeleton className="mx-auto h-6 w-3/4" />
        </CardTitle>
        <CardDescription className="w-full">
          <div className="mx-auto flex max-w-[220px] flex-col gap-1">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-10 w-full" />
      </CardContent>
      <CardFooter className="mt-auto">
        <div className="flex w-full flex-col gap-2">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      </CardFooter>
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
      <p className="mb-4 text-gray-600">{subMessage} </p>
      <Button onClick={() => refetch()}>Retry</Button>
    </div>
  );
}
