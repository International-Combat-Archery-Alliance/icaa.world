import { DateTime } from 'luxon';
import type { Event } from '@/hooks/useEvent';

export type RegistrationWindow = 'not-open' | 'open' | 'closed';

export function registrationWindow(
  event: Event,
  now: DateTime = DateTime.now(),
): RegistrationWindow {
  const closeTime = DateTime.fromISO(event.registrationCloseTime, {
    zone: event.timeZone,
  });
  if (now > closeTime) return 'closed';

  if (event.registrationOpenTime) {
    const openTime = DateTime.fromISO(event.registrationOpenTime, {
      zone: event.timeZone,
    });
    if (now < openTime) return 'not-open';
  }

  return 'open';
}
