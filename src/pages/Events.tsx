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
import { registrationWindow } from '@/lib/registrationWindow';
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

  const { circuitGroups, standaloneEvents } = groupEventsByCircuit(
    events,
    circuits,
  );

  const standaloneSorted = [...standaloneEvents].sort((a, b) => {
    const aEnded = hasEndedAndClosedRegistration(a);
    const bEnded = hasEndedAndClosedRegistration(b);
    if (aEnded !== bEnded) {
      return aEnded ? 1 : -1;
    }
    return aEnded
      ? eventStartMillis(b) - eventStartMillis(a)
      : eventStartMillis(a) - eventStartMillis(b);
  });

  return (
    <div className="space-y-8">
      {circuitGroups.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-primary text-2xl font-semibold">Circuits</h2>
          <div className="space-y-4">
            {circuitGroups.map((group) => (
              <CircuitCard
                key={group.circuit.id}
                circuit={group.circuit}
                events={group.events}
              />
            ))}
          </div>
        </section>
      ) : null}

      {standaloneSorted.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-primary text-xl font-semibold">
            {circuitGroups.length > 0 ? 'Other Events' : 'Events'}
          </h2>
          <CardGrid>
            {standaloneSorted.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </CardGrid>
        </section>
      ) : null}
    </div>
  );
}

interface CircuitGroup {
  circuit: Circuit;
  events: Event[];
}

// The circuit list endpoint does not populate `circuit.events`, so circuits
// are rehydrated by grouping the events that reference them.
function groupEventsByCircuit(
  events: Event[],
  circuits: Circuit[],
): { circuitGroups: CircuitGroup[]; standaloneEvents: Event[] } {
  const eventsByCircuitId = new Map<string, Event[]>();
  const standaloneEvents: Event[] = [];

  for (const event of events) {
    if (event.circuitId == null) {
      standaloneEvents.push(event);
      continue;
    }

    const members = eventsByCircuitId.get(event.circuitId) ?? [];
    members.push(event);
    eventsByCircuitId.set(event.circuitId, members);
  }

  const circuitGroups = circuits.map((circuit) => {
    const members = eventsByCircuitId.get(circuit.id) ?? [];
    eventsByCircuitId.delete(circuit.id);
    return {
      circuit,
      events: members.sort((a, b) => eventStartMillis(a) - eventStartMillis(b)),
    };
  });

  // Events pointing at a circuit we don't know about still get shown.
  for (const members of eventsByCircuitId.values()) {
    standaloneEvents.push(...members);
  }

  return { circuitGroups, standaloneEvents };
}

function eventStartMillis(event: Event): number {
  return DateTime.fromISO(event.startTime, { zone: event.timeZone }).toMillis();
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

const EVENT_STATUS_LABELS: Record<NonNullable<Event['status']>, string> = {
  SETUP: 'Registration',
  QUALIFYING: 'Qualifying',
  PLAYOFFS: 'Playoffs',
  FINALIZED: 'Final',
};

const EVENT_STATUS_BADGE_VARIANTS: Record<
  NonNullable<Event['status']>,
  ComponentProps<typeof Badge>['variant']
> = {
  SETUP: 'outline',
  QUALIFYING: 'secondary',
  PLAYOFFS: 'secondary',
  FINALIZED: 'default',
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
  const logo = circuit.imageName;

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            {logo ? (
              <AssetImage
                src={logo}
                alt={`${circuit.name} logo`}
                imageWidth={320}
                imageFit="scale-down"
                className="h-16 w-16 shrink-0 rounded object-contain"
              />
            ) : null}
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-primary leading-tight text-balance">
                  {circuit.name}
                </CardTitle>
                <Badge variant={STATUS_BADGE_VARIANTS[circuit.status]}>
                  {STATUS_LABELS[circuit.status]}
                </Badge>
              </div>
              <CardDescription>
                {formatCircuitDateRange(circuit)}
              </CardDescription>
            </div>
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
  const status = event.status ?? 'SETUP';
  const window = registrationWindow(event);
  // Temporary: registrationOpenTime is not in the generated SDK yet.
  const openTimeRaw = (
    event as Event & { registrationOpenTime?: string | null }
  ).registrationOpenTime;
  const openRegDate = openTimeRaw
    ? DateTime.fromISO(openTimeRaw, { zone: event.timeZone })
    : null;

  const byIndividualOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByIndividual',
  );
  const byTeamOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByTeam',
  );

  return (
    <div className="hover:bg-accent/50 relative flex flex-row items-start gap-3 rounded-md border p-3 transition-colors">
      {event.imageName ? (
        <AssetImage
          src={event.imageName}
          alt={`${event.name} logo`}
          imageWidth={128}
          imageFit="scale-down"
          className="h-12 w-12 shrink-0 rounded object-contain"
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link
            to={`/events/${event.id}/event-details`}
            className="focus-visible:ring-ring/50 min-w-0 rounded-sm font-medium break-words after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:ring-[3px] focus-visible:outline-none"
          >
            {event.name}
          </Link>
          <Badge variant={EVENT_STATUS_BADGE_VARIANTS[status]}>
            {EVENT_STATUS_LABELS[status]}
          </Badge>
        </div>
        <div className="text-muted-foreground space-y-0.5 text-sm">
          <div>{date.toLocaleString(DateTime.DATE_MED)}</div>
          <div className="break-words">
            {event.location.address.city}, {event.location.address.state}
          </div>
          <div>{event.signUpStats.numTeams} teams</div>
        </div>
        {window === 'not-open' ? (
          openRegDate ? (
            <div className="text-muted-foreground mt-2 text-sm">
              Registration opens{' '}
              {openRegDate.toLocaleString(DateTime.DATE_HUGE)}
            </div>
          ) : null
        ) : window === 'open' &&
          (byIndividualOpt !== undefined || byTeamOpt !== undefined) ? (
          <div className="mt-2 flex flex-wrap gap-2 border-t pt-2">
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
        ) : null}
      </div>
    </div>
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
  const window = registrationWindow(event);
  // Temporary: registrationOpenTime is not in the generated SDK yet.
  const openTimeRaw = (
    event as Event & { registrationOpenTime?: string | null }
  ).registrationOpenTime;
  const openRegDate = openTimeRaw
    ? DateTime.fromISO(openTimeRaw, { zone: event.timeZone })
    : null;
  const isRegistrationClosed = window === 'closed';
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
          {window === 'not-open' ? (
            openRegDate ? (
              <p className="text-muted-foreground pt-2 text-center text-sm">
                Registration opens{' '}
                {openRegDate.toLocaleString(DateTime.DATE_HUGE)}
              </p>
            ) : null
          ) : showRegistrationClosed ? (
            <p className="text-destructive pt-2 text-center font-semibold">
              Registration has closed
            </p>
          ) : window === 'open' ? (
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
          ) : null}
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
