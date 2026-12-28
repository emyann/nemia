/**
 * A list's watch (`?watch=true`) followed over the api's stream: the request opened with the caller's token, asked for the list's objects
 * (`OBJECTS`) or its `Table` a row an event (`ROWS`), each server-sent block decoded by `objects`' `watchEventOf`, and each chunk's
 * events handed to the printer in order, as one burst. It holds no timer: a frame is handed on as it arrives. It answers how the stream
 * ended, or why it never opened. `nemia get -w` prints it (`objects/get-watch.ts`); the channel reads its frames with the same `framesOf`.
 */
import { Option, Schema } from 'effect';
import { Table, TABLE_ACCEPT, watchEventOf, WatchedObject } from 'objects';
import { sessionHeaders } from '../client.ts';
import { statusIn } from '../refused.ts';

/** What a list's watch is asked to send: the `Accept` that asks it, and how a frame's data is read as an event of it. */
type Asked<Event> = { readonly accept: string; readonly decoded: (data: string) => Option.Option<Event> };

const ObjectEvent = watchEventOf(WatchedObject);
const RowEvent = watchEventOf(Table);

/** One event of a list's watch, its object any kind's. */
export type ObjectWatched = typeof ObjectEvent.Type;

/** One event of a list's watch asked as a `Table`, its object a `Table` of one row. */
export type RowWatched = typeof RowEvent.Type;

/** A list's watch asked for its objects. */
export const OBJECTS = {
  accept: 'text/event-stream',
  decoded: Schema.decodeUnknownOption(Schema.fromJsonString(ObjectEvent)),
} satisfies Asked<ObjectWatched>;

/** A list's watch asked as a `Table`. */
export const ROWS = {
  accept: `text/event-stream, ${TABLE_ACCEPT}`,
  decoded: Schema.decodeUnknownOption(Schema.fromJsonString(RowEvent)),
} satisfies Asked<RowWatched>;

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

/** How a followed list ended: its stream closed or broke, the api refused it (a status, its words), or no api answered. */
export type Followed = { kind: 'ended' } | { kind: 'refused'; status: number; said: string; bare: boolean } | { kind: 'none'; why: string };

/**
 * Follows the watch at `url` until its stream ends or `signal` aborts.
 * @param url The list's watch URL.
 * @param asked What the watch is asked to send: `OBJECTS` or `ROWS`.
 * @param onBurst Called with the events one read of the stream held, in order.
 * @param signal Aborts the request: an abort is thrown, not answered.
 */
export async function followList<Event>(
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
      const events = data.flatMap((one) => {
        const event = asked.decoded(one);
        if (Option.isSome(event)) return [event.value];
        console.error('nemia get: a frame of the watch is no event this nemia reads, and is left out; the watch goes on.');
        return [];
      });
      if (events.length) onBurst(events);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
