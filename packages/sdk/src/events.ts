/**
 * Which events a program is handed, in what order, how often a hook is tried, and where the program follows them from. Pure, and proved
 * by `contracts/events.contract.ts`, whose count of tries is said again here, since a source takes no value of a contract.
 */
import type { HandsOver, ListensTo, NextOf, Passed, StartOf, TriedAgainAfter } from '../contracts/events.contract.ts';

export type { Entry, KeptPlace, Label, Standing, Start } from '../contracts/events.contract.ts';

/**
 * Whether a hook listens to an event.
 * @param entry What the hook listens to.
 * @param heard The event.
 */
export const listensTo: ListensTo = (entry, heard) =>
  entry.event === heard.event &&
  (entry.workflow === null || entry.workflow === heard.workflow) &&
  (entry.step === null || entry.step === heard.step) &&
  entry.labels.every((label) => heard.labels.some((one) => one.key === label.key && one.value === label.value));

/**
 * Whether an event is handed over, or skipped as a repeat.
 * @param cursor The event, by its cursor.
 * @param settled The events after the place that are settled.
 * @param held The events this process holds, not settled yet.
 */
export const handsOver: HandsOver = (cursor, settled, held) => !settled.includes(cursor) && !held.includes(cursor);

/**
 * Which event of a run is handed over now, by its place in the list; -1 for none.
 * @param run Where each event of the run stands, the oldest first.
 */
export const nextOf: NextOf = (run) => (run.some((one) => one === 'calling') ? -1 : run.findIndex((one) => one === 'ready'));

/**
 * How long until a hook that threw is called again for its event, in milliseconds; null where the event is dropped.
 * @param tries How many times the hook was called for the event.
 */
export const triedAgainAfter: TriedAgainAfter = (tries) => {
  if (tries >= 4) return null;
  if (tries === 1) return 1_000;
  return tries === 2 ? 10_000 : 60_000;
};

/**
 * How many of the events after the place it moves past.
 * @param settled Whether each is settled, in the order they arrived.
 */
export const passed: Passed = (settled) => {
  const first = settled.findIndex((one) => !one);
  return first < 0 ? settled.length : first;
};

/**
 * Where the program follows the events from.
 * @param kept The place found.
 * @param expired Whether the feed no longer holds that place.
 */
export const startOf: StartOf = (kept, expired) => {
  if (kept.kind === 'none') return { from: 'now', skippedSince: null };
  return kept.kind === 'kept' && !expired ? { from: 'place' } : { from: 'now', skippedSince: kept.since };
};
