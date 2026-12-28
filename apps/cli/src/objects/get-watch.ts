/**
 * `nemia get <resource> -w`: the api's watch of a list (`?watch=true`) followed and printed in the output asked, each change as its
 * frame arrives (`followList`, which holds no timer). `-o name` prints `<plural>/<name>` per change, `-o json` and `-o yaml` each
 * object, or with `--output-watch-events` each `{type, object}`; a BOOKMARK is never printed. For the table the watch is asked as a
 * `Table`: each event carries its object's row, so no list is asked again. The table is printed whole at the first BOOKMARK, and after that
 * each burst of changes prints a line for each object that changed, without the header: its new row, or for a removal the row last had of
 * it (`rowPrintedOf`), since the api keeps no row of what is gone.
 *
 * It runs until a signal, which answers 128 and its number, or until the stream ends, which is refused with exit `WATCH_ENDED`, naming
 * the command to type again: a watch never ends by success. Where the watch failed and said why (an ERROR), the refusal is that Status,
 * with the same exit code, and names the command only where asking again may work (a 410, or 500 and more).
 */
import { Effect } from 'effect';
import { isObject } from 'effect/Predicate';
import { type Table, type TableAsked, type TableRow, tableLines } from 'objects';
import { stringify } from 'yaml';
import { olderThanThis, unanswered } from '../client.ts';
import { served } from '../daemon.ts';
import { type ObjectsUrls, urlsAt } from '../objects.ts';
import { Refused, statusWords } from '../refused.ts';
import { followList, type Followed, OBJECTS, type ObjectWatched, ROWS, type RowWatched } from '../watch/list.ts';
import { runMain } from '../watch/watch.ts';
import type { RowPrintedOf } from '../../contracts/watched-row.contract.ts';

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
  /** The table as it is printed: with a NAMESPACE column where the list is across all. */
  readonly shown: (table: Table) => Table;
  /** The command that follows the same list, named where the stream ends. */
  readonly again: string;
};

/** The key an object is known by: its namespace and its name. */
const keyOf = (object: unknown) => {
  const metadata = isObject(object) ? object.metadata : undefined;
  if (!isObject(metadata)) return '';
  return `${typeof metadata.namespace === 'string' ? metadata.namespace : ''}/${typeof metadata.name === 'string' ? metadata.name : ''}`;
};

/**
 * What a watched table holds: the columns last sent, the row last had of each object by its key (a row of no object by a key of its own),
 * whether the first state was printed, and whether the header was.
 */
type Held = { columns: Table['columnDefinitions']; readonly rows: Map<string, TableRow>; stated: boolean; headed: boolean };

/**
 * Which row a change of a watched table prints, or none (`watched-row.contract.ts`).
 * @param change What happened to the object.
 * @param carried Whether its event carries the object's cells.
 * @param held Whether the row last had of it is held.
 * @public
 */
export const rowPrintedOf: RowPrintedOf = (change, carried, held) => {
  if (change === 'DELETED' && held) return 'held';
  return carried ? 'sent' : 'none';
};

/** What the objects of a burst print as, in the object outputs. */
function objectsPrinted(list: WatchedList, events: readonly ObjectWatched[], state: { first: boolean }) {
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

/** The lines of `rows` under the columns `held`, the header only the first time. */
function rowsPrinted(list: WatchedList, rows: readonly TableRow[], held: Held) {
  const table = { kind: 'Table', apiVersion: 'meta.k8s.io/v1', metadata: {}, columnDefinitions: held.columns, rows } satisfies Table;
  const lines = tableLines(list.shown(table), list.how);
  for (const line of held.headed ? lines.slice(1) : lines) process.stdout.write(`${line}\n`);
  held.headed = held.headed || lines.length > 0;
}

/** The rows `held` moved by the change `event`, each line it prints kept in `lines` under its object's key. */
function rowsMoved(event: Exclude<RowWatched, { type: 'BOOKMARK' }>, held: Held, lines: Map<string, TableRow>) {
  if (event.object.columnDefinitions.length > 0) held.columns = event.object.columnDefinitions;
  for (const row of event.object.rows) {
    const key = row.object === undefined ? `#${held.rows.size}` : keyOf(row.object);
    const last = held.rows.get(key);
    const which = rowPrintedOf(event.type, row.cells.length > 0, last !== undefined);
    const printed = which === 'held' ? last : which === 'sent' ? row : undefined;
    if (printed !== undefined) lines.set(key, printed);
    if (event.type === 'DELETED') held.rows.delete(key);
    else held.rows.set(key, row);
  }
}

/** A burst's rows: the whole table at the first BOOKMARK, then a line for each object that changed, in the order they first did. */
function burstPrinted(list: WatchedList, events: readonly RowWatched[], held: Held) {
  const lines = new Map<string, TableRow>();
  for (const event of events) {
    if (event.type !== 'BOOKMARK') rowsMoved(event, held, lines);
    else if (!held.stated) {
      rowsPrinted(list, [...held.rows.values()], held);
      held.stated = true;
      lines.clear();
    }
  }
  if (held.stated) rowsPrinted(list, [...lines.values()], held);
}

/** What the stream's end was, as the refusal that exits with it. */
function endedAs(list: WatchedList, base: string, url: string, got: Followed) {
  if (got.kind === 'refused')
    return got.status === 404 && got.bare ? olderThanThis('get', base, new URL(url).pathname) : new Refused(got.said);
  if (got.kind === 'none') return unanswered('get', base, new Error(got.why));
  if (got.kind === 'failed') {
    const { status } = got;
    const again = status.code === 410 || status.code >= 500 ? `\nType \`${list.again}\` to follow it again (exit ${WATCH_ENDED})` : '';
    return new Refused(`nemia get: the watch ended: ${statusWords(status)}${again}`, WATCH_ENDED, status);
  }
  return new Refused(
    `nemia get: the watch ended because the api closed its stream. Type \`${list.again}\` to follow it again (exit ${WATCH_ENDED})`,
    WATCH_ENDED,
  );
}

/**
 * Follows `list` and prints each change as it comes, until a signal (answers 128 and its number) or the stream's end (thrown as a
 * `Refused` with `WATCH_ENDED`, holding the Status of an ERROR), or the api's refusal of the open.
 * @param list What is followed and how it is printed.
 */
export async function watched(list: WatchedList) {
  const base = await served('get');
  const url = list.url(urlsAt(base));
  const follow = (signal: AbortSignal) => {
    if (list.output === 'table') {
      const held: Held = { columns: [], rows: new Map(), stated: false, headed: false };
      return followList(url, ROWS, (events) => burstPrinted(list, events, held), signal);
    }
    const state = { first: true };
    return followList(url, OBJECTS, (events) => objectsPrinted(list, events, state), signal);
  };
  const program = Effect.tryPromise({
    try: async (signal) => {
      const got = await follow(signal);
      throw endedAs(list, base, url, got);
    },
    catch: (err) => err,
  });
  return runMain(program);
}
