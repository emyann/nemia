/**
 * The feed's lines as Events (`Event`, `EventList`, from `objects`), read through the Feed door. A list reads the feed in the order it was
 * written, from the cursor its `continue` token carries (0 where it carries none), keeps the lines the feed's own selector takes
 * (`selects`, as `/api/feed/stream?selector=` does) and, for a namespace, those `eventNamespace` puts there, then cuts the page
 * (`pageSizeOf`, within a list's bounds, `LIST_PAGE`). It reads the feed only until it holds one kept line more than the page, which says a
 * next page is there, never to the feed's end: so a page that is not the last counts no `remainingItemCount`, which Kubernetes leaves a
 * server to omit, and the last counts 0. An event is read by its name, the cursor of its row: one read of that row alone, never
 * the rest of the
 * feed. Every page carries the feed's end as read before it (`metadata.resourceVersion`), the cursor a watch of the
 * events from now starts at (`?watch=true&resourceVersion=`): read before the page, so a reader that lists and then watches may be sent
 * one event twice, never miss one.
 */
import { Effect } from 'effect';
import { type Event, type EventList, LIST_PAGE, type PageBounds } from 'objects';
import { FeedDoor } from '../feed/feed.store.ts';
import { listOf, selectorsRefused, type ObjectQuery } from '../object/listed.verb.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { parseSelectors, selects } from '../watch/selector.ts';
import type { FeedLine } from '../feed/index.ts';
import { eventOf } from './event.ts';
import { feedCursorRead, feedCursorText } from '../feed/index.ts';
import { continuedAfter, continueToken, pageSizeOf } from '../object/page.ts';

/** What a list of events is asked: its namespace (none for every event, cluster-scoped too), `?limit=`, `?continue=`, its selectors. */
export type EventQuery = ObjectQuery;

/**
 * Which lines of the feed are Events of a list asked `query` — those its selectors take (`selects`) and, for a namespace, those
 * `eventNamespace` puts there — as a function of a line and the id of its row: the Event, or undefined for a line the list
 * leaves out. The one rule a page of events and a watch of them (the api's, following the feed) both read. Its selectors are taken as
 * given: a list refuses one that is not before anything is read.
 * @param query The list asked: its namespace, and its label selectors, taken as given.
 */
export const eventKept = (query: Pick<EventQuery, 'namespace' | 'labelSelector'>) => {
  const selectors = parseSelectors(query.labelSelector ?? []);
  return (line: FeedLine, id: number) => {
    if (!selects(selectors, line)) return undefined;
    const event = eventOf(line, id);
    return (query.namespace === undefined || event.metadata.namespace === query.namespace ? event : undefined) satisfies Event | undefined;
  };
};

/**
 * A page of the feed's events (`EventList`), within `bounds` (a list's, `LIST_PAGE`, unless a test shortens them); `Invalid` for a
 * selector, a limit or a token that is not one, or a cursor refused. The feed is read from the cursor in steps of as many lines as the
 * page still lacks, until it holds one kept event past the page or the feed ends.
 */
export const eventList = Effect.fn('eventList')(function* (query: EventQuery, bounds: PageBounds = LIST_PAGE) {
  const refused = selectorsRefused(query.labelSelector ?? [], 'event');
  if (refused !== undefined) return yield* Effect.fail(refused);
  const size = pageSizeOf(query.limit ?? null, bounds);
  if (size === undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.limit' }] },
        message: `limit ${String(query.limit)} is no whole number from 1: pass ?limit=<n>, n from 1, or leave limit out for the default page`,
      }),
    );
  const kept = eventKept(query);
  let cursor = 0;
  if (query.continue !== undefined) {
    const after = continuedAfter(query.continue);
    if (after instanceof Invalid) return yield* Effect.fail(after);
    const door = yield* FeedDoor;
    const at = feedCursorRead(after, yield* door.lines.span());
    if (at.kind !== 'at')
      return yield* Effect.fail(
        new Invalid({
          details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.continue' }] },
          message: `continue ${JSON.stringify(query.continue)} carries no cursor the feed holds: pass the continue a page of GET /api/events answered, as it is, or leave continue out to read from the first event`,
        }),
      );
    cursor = at.id;
  }
  const door = yield* FeedDoor;
  const end = feedCursorText(yield* door.lines.end());
  const events: Event[] = [];
  for (;;) {
    const wanted = size + 1 - events.length;
    const read = yield* door.lines.read(cursor, wanted);
    read.lines.forEach((line, i) => {
      const id = read.ids[i];
      const event = id === undefined ? undefined : kept(line, id);
      if (event !== undefined) events.push(event);
    });
    cursor = read.cursor;
    if (events.length > size || read.lines.length < wanted) break;
  }
  const items = events.slice(0, size);
  const last = items.at(-1);
  const list: EventList = {
    ...listOf('Event', { remainingItemCount: 0 }, items),
    metadata:
      events.length > size && last !== undefined
        ? { continue: continueToken(last.metadata.resourceVersion), resourceVersion: end }
        : { remainingItemCount: 0, resourceVersion: end },
  };
  return list;
});

/** The event named `name`, the cursor of its row, in `namespace` where one is given; `NotFound` where there is none. */
export const eventObject = Effect.fn('eventObject')(function* (name: string, namespace?: string) {
  const missing = new NotFound({
    details: { kind: 'Event', name },
    message: `no event ${JSON.stringify(name)}${namespace !== undefined ? ` in namespace ${namespace}` : ''}: an event is named by the cursor of its row in the feed — GET /api/events lists them`,
  });
  const door = yield* FeedDoor;
  const at = feedCursorRead(name, yield* door.lines.span());
  if (at.kind !== 'at' || at.id === 0) return yield* Effect.fail(missing);
  const read = yield* door.lines.read(at.id - 1, 1);
  const line = read.lines[0];
  if (line === undefined || read.ids[0] !== at.id) return yield* Effect.fail(missing);
  const event: Event = eventOf(line, at.id);
  if (namespace !== undefined && event.metadata.namespace !== namespace) return yield* Effect.fail(missing);
  return event;
});
