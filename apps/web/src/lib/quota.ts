/**
 * The words of the quota over a factory's page (`QuotaLine`), from what the api judged (`Quota`). Pure: the time and the time zone are
 * handed in, the browser's own on the page.
 */
import { format, isSameDay } from 'date-fns';
import type { Quota, QuotaWindow } from './api/quota.ts';
import { durationWords } from './duration.ts';
import { agoWords } from './runWords.ts';
import { timeOfDay, unreadable, UNREADABLE, zoneOf } from 'ui/facts/timeOfDay';

/**
 * A time as a person reads it where they are, as `timeOfDay` writes it: `4:40 PM` on the day of `now`, `Tue 9:00 AM` on another, its
 * weekday in date-fns's English, wherever the browser is. `UNREADABLE` where `at` or `now` does not parse.
 * @param at The time to say.
 * @param now The instant it is now, which sets whether the weekday is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function clockWord(at: Date, now: Date, timeZone?: string) {
  if (unreadable(at, now)) return UNREADABLE;
  const zone = zoneOf(timeZone);
  const time = timeOfDay(at, timeZone);
  return isSameDay(at, now, zone) ? time : `${format(at, 'EEE', zone)} ${time}`;
}

/** One window as the header says it: its label, the percentage used, and when it resets — or that it has, since the reading. */
export type WindowWords = { key: string; label: string; used: string; resets: string | null; marked: boolean };

/**
 * One window of a reading as the header says it (`WindowWords`): its label, the percentage used, rounded, and when it resets,
 * or that it reset since the reading; marked where the api marked it and it has not reset.
 * @param w The window, as the api judged it.
 * @param now The instant it is now, against which the reset is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function windowWords(w: QuotaWindow, now: Date, timeZone?: string) {
  const at = w.resetsAt ? clockWord(new Date(w.resetsAt), now, timeZone) : null;
  return {
    key: w.key,
    label: w.label,
    used: `${Math.round(w.usedPercentage)}%`,
    resets: at && (w.reset ? `reset ${at}, not read since` : `resets ${at}`),
    marked: w.marked && !w.reset,
  };
}

/**
 * The last good reading beside a state with no windows of its own: its windows, and `as of 11:20 AM, 25 minutes ago`. Null when there is
 * none.
 * @param q The quota, as the api judged it.
 * @param now The instant it is now, against which the reading's time is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function lastWords(q: Quota, now: Date, timeZone?: string) {
  if (q.state === 'fresh' || !q.last?.windows.length) return null;
  const at = new Date(q.last.askedAt);
  return {
    windows: q.last.windows.map((w) => windowWords(w, now, timeZone)),
    asOf: `as of ${clockWord(at, now, timeZone)}, ${agoWords(at, now)}`,
  };
}

/**
 * How old a `fresh` reading is, as the header says it beside its windows: `read 4 minutes ago` for an ask's answer, and `as of a
 * session's turn 4 minutes ago` for windows a token's sessions heard (`heard`), which no ask read. Null where neither time is held.
 * @param q The quota, as the api judged it.
 * @param now The instant it is now, against which the reading's age is said.
 */
export function readingAge(q: Quota, now: Date) {
  if (q.heard) return `as of a session's turn ${agoWords(new Date(q.heard.at), now)}`;
  return q.askedAt ? `read ${agoWords(new Date(q.askedAt), now)}` : null;
}

/**
 * The age of a reading the api says is old (`stale`), beside its figure: `old 10h 22m`, the word first so that it is
 * read where the room runs out. Null for any other.
 * @param q The quota, as the api judged it.
 * @param now The instant it is now, against which the reading's age is said.
 */
export function oldWords(q: Quota, now: Date) {
  const at = q.heard?.at ?? (q.state === 'fresh' ? q.askedAt : q.last?.askedAt);
  return q.stale && at ? `old ${durationWords(now.getTime() - Date.parse(at), 'minute')}` : null;
}

/**
 * What the hover says of a reading: where it came from, the rule the header marks it by, and that dimmed numbers are the last reading.
 * @param q The quota, as the api judged it.
 * @param now The instant it is now, against which each time is said.
 * @param timeZone The IANA time zone to say it in, or undefined for the person's own.
 */
export function quotaTitle(q: Quota, now: Date, timeZone?: string) {
  const from = q.heard
    ? `Heard from a session at ${clockWord(new Date(q.heard.at), now, timeZone)}`
    : q.state === 'fresh' && q.askedAt
      ? `Read at ${clockWord(new Date(q.askedAt), now, timeZone)}${q.subscription ? ` (${q.subscription} plan)` : ''}`
      : q.state === 'unanswered' && q.againAt
        ? `Next ask at ${clockWord(new Date(q.againAt), now, timeZone)}`
        : 'No reading now';
  const last = lastWords(q, now, timeZone) ? ' Dimmed: the last reading.' : '';
  return `${from}; marked at ${q.markAt}%.${last}`;
}
