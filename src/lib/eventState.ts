import type { Event } from '@/hooks/useEvent';

export type EventDisplayState = 'upcoming' | 'live' | 'results';

export function eventDisplayState(event: Event): EventDisplayState {
  if (event.status === 'FINALIZED') return 'results';
  if (event.status === 'QUALIFYING' || event.status === 'PLAYOFFS') {
    return 'live';
  }
  return 'upcoming';
}
