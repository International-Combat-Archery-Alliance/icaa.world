import type { Event } from '@/hooks/useEvent';
import { Card, CardContent } from '@/components/ui/card';
import { AssetImage } from '@/components/AssetImage';
import { Button } from '@/components/ui/button';
import { formatMoney } from '@/lib/money';
import { DateTime } from 'luxon';
import { Share2, CalendarPlus, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { registrationWindow } from '@/lib/registrationWindow';

interface EventDetailsCardProps {
  event: Event;
  embedded?: boolean;
}

export function EventDetailsCard({
  event,
  embedded = false,
}: EventDetailsCardProps) {
  const startTime = DateTime.fromISO(event.startTime, { zone: event.timeZone });
  const endTime = DateTime.fromISO(event.endTime, { zone: event.timeZone });
  const dateString = `${startTime.toLocaleString(DateTime.DATE_HUGE)} at ${startTime.toLocaleString(DateTime.TIME_SIMPLE)} to ${endTime.toLocaleString({ ...DateTime.TIME_WITH_SHORT_OFFSET, second: undefined })}`;

  const byIndividualOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByIndividual',
  );
  const byTeamOpt = event.registrationOptions.find(
    (e) => e.registrationType === 'ByTeam',
  );

  // While registration has not opened, the date/time and price are treated as
  // "not finalized" and hidden; only name, logo, and location are shown.
  const regWindow = registrationWindow(event);
  const hideUnfinalized = regWindow === 'not-open';

  const googleCalendarUrl = (() => {
    const start = startTime.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    const end = endTime.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    const details = `Event: ${event.name}`;
    const location = `${event.location.name}, ${event.location.address.street}, ${event.location.address.city}`;

    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: event.name,
      dates: `${start}/${end}`,
      details: details,
      location: location,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  })();

  const handleDownloadIcs = () => {
    const start = startTime.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    const end = endTime.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
    const location = `${event.location.name}, ${event.location.address.street}, ${event.location.address.city}`;

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `URL:${window.location.href}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${event.name}`,
      `DESCRIPTION:Join us for ${event.name}!`,
      `LOCATION:${location}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');

    const blob = new Blob([icsContent], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${event.name.replace(/\s+/g, '-')}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShare = async () => {
    const shareData = {
      title: event.name,
      text: `Check out ${event.name}!`,
      url: window.location.href,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        console.error('Error sharing:', err);
      }
    } else {
      navigator.clipboard.writeText(window.location.href);
      alert('Link copied to clipboard!');
    }
  };

  const content = (
    <div className="flex min-w-0 flex-col items-center gap-6 md:flex-row md:items-start">
      {event.imageName && (
        <AssetImage
          src={event.imageName}
          alt={`${event.name} logo`}
          imageWidth={320}
          imageFit="scale-down"
          className="h-32 w-32 flex-shrink-0 rounded-md object-contain"
        />
      )}
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            'grid min-w-0 gap-1 text-center md:text-left',
            embedded && '2xl:grid-cols-2 2xl:gap-x-8',
          )}
        >
          <div className="space-y-1">
            <p>
              <strong>Event:</strong> {event.name}
            </p>
            {!hideUnfinalized ? (
              <p>
                <strong>Date:</strong> {dateString}
              </p>
            ) : null}
            <p>
              <strong>Venue:</strong> {event.location.name}
            </p>
          </div>
          <div className="space-y-1">
            <p>
              <strong>Address:</strong> {event.location.address.street},{' '}
              {event.location.address.city}, {event.location.address.state},{' '}
              {event.location.address.postalCode}
            </p>
            {!hideUnfinalized && byIndividualOpt && (
              <p>
                <strong>Free Agent Price:</strong>{' '}
                {formatMoney(byIndividualOpt.price)}
              </p>
            )}
            {!hideUnfinalized && byTeamOpt && (
              <p>
                <strong>Team Price:</strong> {formatMoney(byTeamOpt.price)}
              </p>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="outline"
            className="w-full md:w-auto"
            onClick={handleShare}
          >
            <Share2 className="mr-2 h-4 w-4" />
            Share
          </Button>
          {!hideUnfinalized ? (
            <>
              <Button variant="outline" className="w-full md:w-auto" asChild>
                <a
                  href={googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <CalendarPlus className="mr-2 h-4 w-4" />
                  Google Calendar
                </a>
              </Button>
              <Button
                variant="outline"
                className="w-full md:w-auto"
                onClick={handleDownloadIcs}
              >
                <Download className="mr-2 h-4 w-4" />
                iCal / Outlook
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );

  if (embedded) return content;

  return (
    <Card className="mx-auto mb-8 w-full max-w-screen-lg">
      <CardContent className="p-6">{content}</CardContent>
    </Card>
  );
}
