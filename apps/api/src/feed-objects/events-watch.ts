/**
 * The Event lists' watch (decision 23: the feed is the Event's watch): rather than read the whole feed again for every line it writes,
 * the watch follows it (`followFeed`) and makes each line an Event by the rule a page of events reads (`eventKept`), in the namespace
 * and by the selectors the list was asked, each line's name the cursor of its row. The watch sends each as ADDED once (`watchable`), or,
 * asked as a `Table`, as the row a page of events prints of it (`eventTable`).
 */
import type { Duration } from 'effect';
import { Stream } from 'effect';
import { eventKept, eventTable, followFeed } from 'agent-orchestrator';
import { API_VERSION } from 'objects';
import type { Follow } from '../watch/index.ts';

/**
 * The namespace a path of the Event lists names, `/api/namespaces/<ns>/events`, or none for `/api/events`: read off the path, which the
 * mount serves on one wildcard (`.all('/api/*')`) that names no parameter.
 */
const namespaceOf = (url: string) => {
  const named = /^\/api\/namespaces\/([^/]+)\//.exec(new URL(url).pathname)?.[1];
  if (named === undefined) return undefined;
  try {
    return decodeURIComponent(named);
  } catch {
    return named;
  }
};

/**
 * The Events a watch of `/api/events` or `/api/namespaces/<ns>/events` follows, from the row `from` of the feed.
 * @param c The request's context, read for its namespace and label selectors.
 * @param from The id of the feed's row to follow from.
 * @param beat How often the feed is read, or undefined for the default.
 */
export const eventsFollowed: Follow = (c, from, beat: Duration.Input | undefined) => {
  const kept = eventKept({
    namespace: namespaceOf(c.req.url),
    labelSelector: [...(c.req.queries('labelSelector') ?? []), ...(c.req.queries('selector') ?? [])],
  });
  return followFeed(from, beat === undefined ? {} : { beat }).pipe(
    Stream.filter((f) => f.kind === 'line'),
    Stream.map((f) => {
      const object = kept(f.line, f.cursor);
      const table = (event: NonNullable<typeof object>) =>
        eventTable({ apiVersion: API_VERSION, kind: 'EventList', metadata: {}, items: [event] });
      return { followed: object === undefined ? undefined : { object, table: () => table(object) }, at: f.cursor };
    }),
  );
};
