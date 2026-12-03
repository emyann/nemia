/**
 * `nemia get <resource> -w`: the api's watch of a list (`?watch=true`) followed and printed in the output asked, each change as its
 * frame arrives (`followList`, which holds no timer). `-o name` prints `<plural>/<name>` per change, `-o json` and `-o yaml` each
 * object, or with `--output-watch-events` each `{type, object}`; a BOOKMARK is never printed. The api sends no Table on a watch, so
 * the table is printed whole at the first BOOKMARK, from the list's own Table, and after that each burst of changes asks the Table
 * again and prints the rows of the objects that changed (for a removal, the row last printed), without the header.
 *
 * It runs until a signal, which answers 128 and its number, or until the stream ends, which is refused with exit `WATCH_ENDED`, naming
 * the command to type again: a watch never ends by success.
 */
import { Effect } from 'effect';
import { isObject } from 'effect/Predicate';
import { type Table, type TableAsked, tableLines } from 'objects';
import { stringify } from 'yaml';
import { olderThanThis, unanswered } from '../client.ts';
import { served } from '../daemon.ts';
import { type ObjectsUrls, urlsAt } from '../objects.ts';
import { Refused } from '../refused.ts';
import { followList, type Followed, type Watching } from '../watch/list.ts';
import { runMain } from '../watch/watch.ts';

/** The exit code of a watch whose stream ended: apart from 2, a usage refusal, and 128 and a signal's number. */
const WATCH_ENDED = 3;

/** What `get -w` follows and how it prints it. */
type WatchedList = {
  /** The resource's plural, as `-o name` prefixes it. */
  readonly plural: string;
  readonly output: 'table' | 'json' | 'yaml' | 'name';
  /** Whether each change is printed as `{type, object}`. */
  readonly events: boolean;
  /** The columns the table is asked to print. */
  readonly how: TableAsked;
  /** The list's watch URL, built from the `Api`. */
  readonly url: (urls: ObjectsUrls) => string;
  /** The list's Table, asked again. */
  readonly table: () => Promise<Table>;
  /** The command that follows the same list, named where the stream ends. */
  readonly again: string;
};

/** The key an object is known by: its namespace and its name. */
const keyOf = (object: unknown) => {
  const metadata = isObject(object) ? object.metadata : undefined;
  if (!isObject(metadata)) return '';
  return `${typeof metadata.namespace === 'string' ? metadata.namespace : ''}/${typeof metadata.name === 'string' ? metadata.name : ''}`;
};

/** The state a printed table is in: the rows last read, by their object's key, and whether the header was printed. */
type Printed = { rows: Map<string, Table['rows'][number]>; headed: boolean; first: boolean };

/** What the objects of a burst print as, in the object outputs. */
function objectsPrinted(list: WatchedList, events: readonly Watching[], state: Printed) {
  for (const event of events) {
    if (event.type === 'BOOKMARK') continue;
    if (list.output === 'name') {
      process.stdout.write(`${list.plural}/${event.object.metadata.name}\n`);
      continue;
    }
    const shown = list.events ? { type: event.type, object: event.object } : event.object;
    if (list.output === 'json') process.stdout.write(`${JSON.stringify(shown, null, 2)}\n`);
    else process.stdout.write(`${state.first ? '' : '---\n'}${stringify(shown)}`);
    state.first = false;
  }
}

/** The table's lines for `rows`, the header only the first time. */
function rowsPrinted(list: WatchedList, table: Table, rows: Table['rows'], state: Printed) {
  const lines = tableLines({ ...table, rows }, list.how);
  for (const line of state.headed ? lines.slice(1) : lines) process.stdout.write(`${line}\n`);
  state.headed = state.headed || lines.length > 0;
}

/** A burst's table rows: the rows of each object that changed, or the row last printed of one removed; the table's rows are then kept. */
async function tablePrinted(list: WatchedList, events: readonly Watching[], state: Printed, bookmarked: boolean) {
  const changed = events.filter((event) => event.type !== 'BOOKMARK');
  if (!bookmarked && !events.some((event) => event.type === 'BOOKMARK')) return;
  if (changed.length === 0 && state.headed) return;
  const table = await list.table();
  const now = new Map(table.rows.map((row) => [keyOf(row.object), row]));
  const keys = new Set(changed.map((event) => keyOf(event.object)));
  const wanted = bookmarked ? [...keys] : [...now.keys()];
  const rows = wanted.flatMap((key) => {
    const row = now.get(key) ?? state.rows.get(key);
    return row === undefined ? [] : [row];
  });
  rowsPrinted(list, table, rows, state);
  state.rows = now;
}

/** What the stream's end was, as the refusal that exits with it. */
function endedAs(list: WatchedList, base: string, url: string, got: Followed) {
  if (got.kind === 'refused')
    return got.status === 404 && got.bare ? olderThanThis('get', base, new URL(url).pathname) : new Refused(got.said);
  if (got.kind === 'none') return unanswered('get', base, new Error(got.why));
  return new Refused(
    `nemia get: the watch ended because the api closed its stream. Type \`${list.again}\` to follow it again (exit ${WATCH_ENDED})`,
    WATCH_ENDED,
  );
}

/**
 * Follows `list` and prints each change as it comes, until a signal (answers 128 and its number) or the stream's end (thrown as a
 * `Refused` with `WATCH_ENDED`), or the api's refusal of the open.
 * @param list What is followed and how it is printed.
 */
export async function watched(list: WatchedList) {
  const base = await served('get');
  const url = list.url(urlsAt(base));
  const state: Printed = { rows: new Map(), headed: false, first: true };
  let bookmarked = false;
  const program = Effect.tryPromise({
    try: async (signal) => {
      const got = await followList(
        url,
        async (events) => {
          if (list.output === 'table') await tablePrinted(list, events, state, bookmarked);
          else objectsPrinted(list, events, state);
          bookmarked = bookmarked || events.some((event) => event.type === 'BOOKMARK');
        },
        signal,
      );
      throw endedAs(list, base, url, got);
    },
    catch: (err) => err,
  });
  return runMain(program);
}
