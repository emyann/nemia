/**
 * The place a program keeps in the events, in its state folder: the cursor up to which every event is settled, and those settled past
 * it, so that a start after a crash hands over again only what was in a hook. The one writer of `events.json`, written whole beside it
 * and renamed into its place, each write made before the call that asked for it returns.
 */
import fs from 'node:fs';
import path from 'node:path';
import { handsOver, type KeptPlace, passed } from './events.ts';

/** The place as its file holds it: `at`, when it was written. */
type Place = { readonly after: string; readonly settled: readonly string[]; readonly at: string };

/** An event after the place, or how far the watch has sent (`mark`), which is no event. */
export type Arrived = { readonly cursor: string; readonly mark: boolean; settled: boolean };

/** How many events the place moved past are remembered, so that one sent again is known for a repeat. */
const RECENT = 1_000;

/** Whether `value` is a place. */
const isPlace = (value: unknown): value is Place => {
  const place = value as Partial<Place> | null;
  return typeof place?.after === 'string' && typeof place.at === 'string' && Array.isArray(place.settled);
};

/**
 * The place kept in a folder.
 * @param dir The program's state folder.
 */
export const placeIn = (dir: string) => {
  const file = path.join(dir, 'events.json');
  let after: string | undefined;
  let before: readonly string[] = [];
  let arrived: Arrived[] = [];
  let recent: readonly string[] = [];
  let written = '';

  const save = () => {
    if (after === undefined) return;
    const settled = [...before, ...arrived.filter((one) => one.settled && !one.mark).map((one) => one.cursor)];
    const says = JSON.stringify({ after, settled });
    if (says === written) return;
    fs.writeFileSync(`${file}.new`, JSON.stringify({ after, settled, at: new Date().toISOString() } satisfies Place));
    fs.renameSync(`${file}.new`, file);
    written = says;
  };

  const move = () => {
    const count = passed(arrived.map((one) => one.settled));
    after = arrived[count - 1]?.cursor ?? after;
    recent = [...recent, ...arrived.slice(0, count).map((one) => one.cursor)].slice(-RECENT);
    arrived = arrived.slice(count);
    save();
  };

  const mark = (cursor: string) => {
    before = [];
    if (arrived.at(-1)?.mark === true) arrived.pop();
    arrived.push({ cursor, mark: true, settled: true });
    move();
  };

  return {
    /** The place the file holds, read as the program starts: its cursor, and what it is to `startOf`. */
    read: () => {
      if (!fs.existsSync(file)) return { kept: { kind: 'none' } satisfies KeptPlace as KeptPlace, after: '' };
      try {
        const place = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
        if (isPlace(place)) {
          after = place.after;
          before = place.settled;
          return { kept: { kind: 'kept', since: place.at } satisfies KeptPlace as KeptPlace, after };
        }
      } catch {
        before = [];
      }
      return { kept: { kind: 'unread', since: fs.statSync(file).mtime.toISOString() } satisfies KeptPlace as KeptPlace, after: '' };
    },
    /** The arrival of an event that is handed over, which `settle` is given; null for a repeat, which is not. */
    takes: (cursor: string) => {
      const known = arrived.some((one) => one.cursor === cursor);
      const held = arrived.filter((one) => !one.settled).map((one) => one.cursor);
      const settled = arrived.filter((one) => one.settled).map((one) => one.cursor);
      const fresh = handsOver(cursor, [...recent, ...before, ...settled], held);
      if (known || recent.includes(cursor)) return null;
      before = before.filter((one) => one !== cursor);
      const arrival: Arrived = { cursor, mark: false, settled: !fresh };
      arrived.push(arrival);
      if (fresh) return arrival;
      move();
      return null;
    },
    /** Every hook of the event ended or was dropped, or none listens to it. */
    settle: (arrival: Arrived) => {
      arrival.settled = true;
      move();
    },
    /** Every event up to the cursor was sent. */
    mark,
    /** The program starts from the cursor, and forgets what came before: a feed made again gives the same cursors to other events. */
    startFrom: (cursor: string) => {
      recent = [];
      arrived = [];
      mark(cursor);
    },
    /** How many events are not settled. */
    unsettled: () => arrived.filter((one) => !one.settled).length,
  };
};
