import { useTitle } from 'react-use';
import {
  liveRevalidateInterval,
  useGetEvent,
  useGetGames,
  type Event,
} from '@/hooks/useEvent';
import { Link, useParams } from 'react-router-dom';
import { BackButton } from '@/components/BackButton';
import { EventDetailsCard } from '@/components/EventRegDetailsCard';
import { EventLiveUpcomingCard } from '@/components/EventLiveUpcomingCard';
import { LiveBadge } from '@/components/LiveBadge';
import { EventMediaSections } from '@/components/EventMediaSections';
import { EventScheduleCard } from '@/components/EventScheduleCard';
import { EventStandingsCard } from '@/components/EventStandingsCard';
import { EventBracketCard } from '@/components/EventBracketCard';
import { EventPlacementsCard } from '@/components/EventPlacementsCard';
import { PdfEmbed } from '@/components/PdfEmbed';
import { Skeleton } from './ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Button } from './ui/button';
import { eventDisplayState } from '@/lib/eventState';
import { formatMoney } from '@/lib/money';
import { registrationWindow } from '@/lib/registrationWindow';
import { DateTime } from 'luxon';
import { buildPdfEmbedData, parseSafeHttpUrl } from '@/lib/embedUtils';
import { cn } from '@/lib/utils';

function EventDetailsPageSkeleton() {
  return (
    <div className="w-full space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-32" />
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-6 md:flex-row md:items-start">
            <Skeleton className="h-32 w-32 flex-shrink-0 rounded-md" />
            <div className="w-full space-y-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-9 w-48" />
            </div>
          </CardContent>
        </Card>
        <Card className="h-full">
          <CardHeader>
            <Skeleton className="h-8 w-32" />
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-center gap-3">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        {[0, 1].map((section) => (
          <Card key={section}>
            <CardHeader>
              <Skeleton className="h-8 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-64 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-8 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export default function EventDetailsPage() {
  useTitle('Event Details - ICAA');

  const { eventId } = useParams();
  const { data, isLoading } = useGetEvent(eventId!);

  return (
    <div className="mx-auto w-full max-w-screen-2xl px-4 py-4 md:px-6 xl:px-8">
      <div className="mb-4">
        <BackButton to="/events">Back to Events</BackButton>
      </div>
      {isLoading ? (
        <EventDetailsPageSkeleton />
      ) : data ? (
        <EventDetailsTemplate event={data.event} />
      ) : null}
    </div>
  );
}

function EventDetailsTemplate({ event }: { event: Event }) {
  const byIndividualOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByIndividual',
  );
  const byTeamOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByTeam',
  );
  const closeRegDate = DateTime.fromISO(event.registrationCloseTime, {
    zone: event.timeZone,
  });
  const state = eventDisplayState(event);
  const window = registrationWindow(event);
  const openRegDate = event.registrationOpenTime
    ? DateTime.fromISO(event.registrationOpenTime, { zone: event.timeZone })
    : null;
  const isRegistrationClosed = DateTime.now() > closeRegDate;
  const eventStartDate = DateTime.fromISO(event.startTime, {
    zone: event.timeZone,
  });
  const eventEndDate = DateTime.fromISO(event.endTime, {
    zone: event.timeZone,
  });
  const isEventInPast = DateTime.now() > eventEndDate;
  const hasEventStarted = DateTime.now() >= eventStartDate;
  // Hide the registration card once the event starts, except while
  // registration is still open and the event has not finished. That keeps the
  // long-running circuit placeholder event usable without showing a closed
  // registration card on normal completed events.
  const showRegistration =
    !isEventInPast && (!hasEventStarted || !isRegistrationClosed);
  // Live schedule view: revalidate games + standings while IN_PROGRESS.
  // Shared query cache with the cards below, so no extra requests.
  const revalidate = liveRevalidateInterval(event.status);
  const { data: gamesData, isLoading: gamesLoading } = useGetGames(
    event.id,
    revalidate,
  );
  const hasSchedule = gamesLoading
    ? undefined
    : (gamesData?.games ?? []).length > 0;
  const hasOfficialBracket = (gamesData?.games ?? []).some(
    (game) => game.phase === 'PLAYOFF',
  );
  const showProjectedBracket =
    event.status === 'QUALIFYING' &&
    !hasOfficialBracket &&
    (event.playoffFieldSize ?? 0) >= 3;
  const rulesDocUrl = event.rulesDocLink
    ? parseSafeHttpUrl(event.rulesDocLink)
    : null;
  return (
    <div className="w-full space-y-6">
      <div
        className={cn(
          'grid grid-cols-1 gap-6',
          showRegistration && 'xl:grid-cols-[minmax(0,1fr)_20rem]',
        )}
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-primary flex items-center gap-2">
              Details
              {state === 'live' ? <LiveBadge className="text-xs" /> : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <EventDetailsCard event={event} embedded />
          </CardContent>
        </Card>

        {showRegistration ? (
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="text-primary">Registration</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-center">
              {window === 'not-open' ? (
                openRegDate ? (
                  <p className="text-muted-foreground text-sm">
                    Registration opens{' '}
                    {openRegDate.toLocaleString(DateTime.DATE_HUGE)}
                  </p>
                ) : null
              ) : window === 'closed' ? (
                <p className="text-destructive font-semibold">
                  Registration has closed
                </p>
              ) : byIndividualOpt === undefined && byTeamOpt === undefined ? (
                <p className="text-muted-foreground text-sm">
                  Registration is not open yet.
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3">
                    {byIndividualOpt !== undefined ? (
                      <Button
                        asChild
                        className="h-auto min-h-9 w-full text-center whitespace-normal"
                      >
                        <Link to={`/events/${event.id}/register-free-agent`}>
                          Free Agent Sign Up (
                          {formatMoney(byIndividualOpt.price)})
                        </Link>
                      </Button>
                    ) : null}
                    {byTeamOpt !== undefined ? (
                      <Button
                        asChild
                        className="h-auto min-h-9 w-full text-center whitespace-normal"
                      >
                        <Link to={`/events/${event.id}/register-team`}>
                          Team Sign Up ({formatMoney(byTeamOpt.price)})
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-sm">
                    Registration Closes:{' '}
                    {closeRegDate.toLocaleString(DateTime.DATE_HUGE)}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <EventLiveUpcomingCard
        eventId={event.id}
        eventStatus={event.status}
        games={gamesData?.games ?? []}
      />

      {hasOfficialBracket ? (
        <EventPlacementsCard
          eventId={event.id}
          eventStatus={event.status}
          circuitId={event.circuitId}
          circuitPointsOverride={event.circuitPointsOverride}
        />
      ) : null}

      {hasOfficialBracket ? (
        <EventBracketCard eventId={event.id} eventStatus={event.status} />
      ) : null}

      <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
        <EventStandingsCard
          eventId={event.id}
          eventStatus={event.status}
          hasSchedule={hasSchedule}
          tiebreakers={event.tiebreakers}
        />

        <EventScheduleCard
          eventId={event.id}
          eventStatus={event.status}
          hasProjectedPlayoffs={showProjectedBracket}
        />
      </div>

      {showProjectedBracket ? (
        <EventBracketCard
          eventId={event.id}
          eventStatus={event.status}
          mode="projected"
        />
      ) : null}

      <div
        className={cn(
          'grid grid-cols-1 gap-6',
          rulesDocUrl && '2xl:grid-cols-2 2xl:items-start',
        )}
      >
        <div className="space-y-6">
          <EventMediaSections event={event} />
        </div>

        {rulesDocUrl ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-primary">Rules</CardTitle>
            </CardHeader>
            <CardContent>
              <PdfEmbed
                src={buildPdfEmbedData(rulesDocUrl.href).embed}
                title="Event Rules"
                className="h-[50vh]"
              />
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
