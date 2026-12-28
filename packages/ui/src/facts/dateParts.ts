import { format } from 'date-fns';
import { unreadable, zoneOf } from './timeOfDay.ts';

/**
 * The parts of a date as a person reads it in `timeZone`, theirs by default: its year, its month in three letters and its day; each
 * empty for a date that does not parse, which the writers that compose them say as `UNREADABLE` before they ask.
 * @param at The date to say.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function dateParts(at: Date, timeZone?: string) {
  if (unreadable(at)) return { year: '', month: '', day: '' };
  const zone = zoneOf(timeZone);
  return { year: format(at, 'y', zone), month: format(at, 'MMM', zone), day: format(at, 'd', zone) };
}
