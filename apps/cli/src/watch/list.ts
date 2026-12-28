/**
 * A list's watch (`?watch=true`) followed over the api's stream: the request opened with the caller's token, asked for the list's objects
 * (`OBJECTS`) or its `Table` a row an event (`ROWS`), each server-sent block decoded by `objects`' `watchEventOf`, and each chunk's
 * events handed to the printer in order, as one burst. It holds no timer: a frame is handed on as it arrives. It answers how the stream
 * ended, by an ERROR with its Status or by itself, or why it never opened. `nemia get -w` prints it (`objects/get-watch.ts`); the channel
 * reads its frames with the same `framesOf`.
 */
import { Option, Schema } from 'effect';
import { type Status, Table, TABLE_ACCEPT, watchEventOf, WatchedObject } from 'objects';
import { sessionHeaders } from '../client.ts';
import { statusIn } from '../refused.ts';

/** The event a watch that failed ends with. */
type WatchFailed = { readonly type: 'ERROR'; readonly object: Status };

/** What a list's watch is asked to send: the `Accept` that asks it, and how a frame's data is read as an event of it, or its ERROR. */
type Asked<Event> = { readonly accept: string; readonly decoded: (data: string) => Option.Option<Event | WatchFailed> };

const ObjectEvent = watchEventOf(WatchedObject);
const RowEvent = watchEventOf(Table);

/** One event of a list's watch but its ERROR, its object any kind's. */
export type ObjectWatched = Exclude<typeof ObjectEvent.Type, WatchFailed>;

/** One event of a list's watch asked as a `Table` but its ERROR, its object a `Table` of one row. */
export type RowWatched = Exclude<typeof RowEvent.Type, WatchFailed>;

/** A list's watch asked for its objects. */
export const OBJECTS: Asked<ObjectWatched> = {
  accept: 'text/event-stream',
  decoded: Schema.decodeUnknownOption(Schema.fromJsonString(ObjectEvent)),
};

/** A list's watch asked as a `Table`. */
export const ROWS: Asked<RowWatched> = {
  accept: `text/event-stream, ${TABLE_ACCEPT}`,
  decoded: Schema.decodeUnknownOption(Schema.fromJsonString(RowEvent)),
};

/**
 * The `data` of each whole server-sent block of `text`, and what is left after them.
 * @param text The stream's text read so far, blocks parted by a blank line.
 */
export function framesOf(text: string) {
  const blocks = text.split('\n\n');
  const rest = blocks.pop() ?? '';
  const data = blocks.flatMap((block) => {
    const lines = block.split('\n').filter((line) => line.startsWith('data:'));
    return lines.length === 0 ? [] : [lines.map((line) => line.slice(5).replace(/^ /, '')).join('\n')];
  });
  return { data, rest };
}

/**
 * How a followed list ended: its stream closed or broke, the watch failed and said why (an ERROR's Status), the api refused it (a status,
 * its words), or no api answered.
 */
export type Followed =
  | { kind: 'ended' }
  | { kind: 'failed'; status: Status }
  | { kind: 'refused'; status: number; said: string; bare: boolean }
  | { kind: 'none'; why: string };

/** Whether `event` is the ERROR a watch that failed ends with. */
const failedIn = (event: { readonly type: string } | WatchFailed): event is WatchFailed => event.type === 'ERROR';

/** The events the frames `data` hold, up to an ERROR, and that ERROR's Status where one came. A frame that is no event is left out. */
function burstOf<Event extends { readonly type: string }>(data: readonly string[], asked: Asked<Event>) {
  const events: Event[] = [];
  for (const one of data) {
    const event = Option.getOrUndefined(asked.decoded(one));
    if (event === undefined)
      console.error('nemia get: a frame of the watch is no event this nemia reads, and is left out; the watch goes on.');
    else if (failedIn(event)) return { events, failed: event.object };
    else events.push(event);
  }
  return { events, failed: undefined };
}

/**
 * Follows the watch at `url` until its stream ends, an ERROR says why it failed, or `signal` aborts.
 * @param url The list's watch URL.
 * @param asked What the watch is asked to send: `OBJECTS` or `ROWS`.
 * @param onBurst Called with the events one read of the stream held, in order.
 * @param signal Aborts the request: an abort is thrown, not answered.
 */
export async function followList<Event extends { readonly type: string }>(
  url: string,
  asked: Asked<Event>,
  onBurst: (events: readonly Event[]) => void,
  signal: AbortSignal,
) {
  let response: Response;
  try {
    response = await fetch(url, { headers: { accept: asked.accept, ...sessionHeaders() }, signal });
  } catch (err) {
    if (signal.aborted) throw err;
    const cause = (err as { cause?: { code?: string } }).cause;
    return { kind: 'none', why: cause?.code ?? (err as Error).message } satisfies Followed as Followed;
  }
  if (!response.ok || response.body === null) {
    const text = await response.text();
    const said = statusIn(text);
    return {
      kind: 'refused',
      status: response.status,
      said: said ?? `the api answered ${response.status}: ${text.slice(0, 200)}`,
      bare: said === undefined,
    } satisfies Followed as Followed;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  const readOne = async () => {
    try {
      return await reader.read();
    } catch (err) {
      if (signal.aborted) throw err;
      return { done: true, value: undefined } as const;
    }
  };
  try {
    for (;;) {
      const { done, value } = await readOne();
      if (done) return { kind: 'ended' } satisfies Followed as Followed;
      const { data, rest } = framesOf(text + decoder.decode(value, { stream: true }));
      text = rest;
      const { events, failed } = burstOf(data, asked);
      if (events.length) onBurst(events);
      if (failed !== undefined) return { kind: 'failed', status: failed } satisfies Followed as Followed;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
