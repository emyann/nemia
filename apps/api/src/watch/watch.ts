/**
 * Every list watched (`?watch=true`): a list's route wrapped by `watchable` answers it as server-sent events, each an unnamed `message`
 * whose data is the JSON of `watchEventOf(WatchedObject)` (`objects`), the frame HttpApi's `StreamSse({ data })` writes, so a move of
 * the stream under HttpApi changes no client (watch-sse.test.ts holds the frames equal). The stream stays Hono's (decision 27).
 *
 * Asked as a `Table` (`TABLE_ACCEPT`), each event's object is a `Table` of one row (`framer`, frames.ts), read off the list's own table at
 * the same cost: all a watch reads of an object is its metadata, which each row carries. The rows that carry no object (runs not judged)
 * are sent ADDED with the first state and never followed. A BOOKMARK is the same. A list that answers no `Table` refuses it 406.
 *
 * The list is read by the route itself, the URL with `watch` taken out, through every page (`pagesOf`, pages.ts: `WatchPage` objects each,
 * fewer where a page is past the app's answer bound), so a watch answers what the list answers, its selectors and its namespace's refusal
 * with it: a first read that is no 2xx is answered as it is, before any stream.
 *
 * A kind the keyspace watches (`isWatchedKind`) follows revisions (`revisionWatch`): with no `resourceVersion` each object ADDED then a
 * BOOKMARK at the head read before them, a page sent as it is read; with one, the objects changed after it (`kindReplay`), refused 410
 * past the compaction window and 400 past the head. It reads the head on every beat and replays what was written since, so a change is
 * lost to no beat; the runs a replay names are read alone, by their names (`named`, given by the mount), so a change costs what it moved
 * however many runs the store holds. A DELETED carries the object's name, namespace and the revision that removed it, and is sent only on
 * a list asked whole (no namespace, no selector). The runs lists are such a kind, read off the `runs` table (`kindHead`, `kindReplay`): a
 * run is at the revision of its row, which is written when its record, a marker, an ask or its observed status moves (the time measured to
 * the read left out of the status). Any other list is read again on a feed line (`followFeed`, the app's `Beats.feed`) and on a resync
 * every `Beats.watch` (`WATCH_RESYNC`), what changed between two reads being the package's `watchChanges`. A BOOKMARK is sent every
 * `BOOKMARK_EVERY`.
 *
 * Level-triggered: a watch keeps nothing between connections but where one ended at an object too long to answer (`stillTooLong`). Where
 * a revision is compacted away under a watch, a read again is no 2xx, or anything else fails, the stream sends one ERROR carrying the
 * refusal's Status and ends (`watchStreamed`, streamed.ts), and the reader opens it again. A watch of the Event lists asked a
 * `resourceVersion` (`watchStartOf`) is sent no state and follows the feed from that cursor. The feed's reader is held in the stream's
 * scope, which the request's abort interrupts, and let go with it.
 */
import { type Context as RequestContext } from 'hono';
import { Context, type Duration, Effect, Stream } from 'effect';
import {
  BOOKMARK_EVERY,
  cardHeld,
  runHeld,
  FeedDoor,
  feedCursorRead,
  followFeed,
  isWatchedKind,
  kindHead,
  kindReplay,
  parseSelectors,
  selectsLabels,
  watchChanges,
  type KindChange,
  type Versioned,
  type WatchedKind,
} from 'agent-orchestrator';
import { API_VERSION, BadRequest, Gone, LIST_PAGE, NotAcceptable, type Table, TABLE_ACCEPT, type WatchedObject } from 'objects';
import { answeredWith, declaredAs, type Refusal, statusOfRefused } from '../objects/refused.ts';
import { acceptsTable } from '../objects/table.ts';
import { type ApiEnv, Beats, ReadMemo } from '../layer.ts';
import { bookmarkOf, feedBookmarkOf, type Framer, framer } from './frames.ts';
import { pageAsked, pagesOf, type RowSeen, rowsSeen, type Seen, seenOf } from './pages.ts';
import { type SentKeys, sentKeys } from './sent.ts';
import { exitTaken, statusAnswered, watchStreamed, WatchRefused, type Write } from './streamed.ts';
import type { WatchStartOf } from '../../contracts/watch-start.contract.ts';

/** The least time between two reads again of a watched list, however many feed lines arrive. */
const WATCH_SETTLE: Duration.Input = '500 millis';

/** How often a watched list is read again though no feed line came: a change on disk no line says is sent this late at most. */
const WATCH_RESYNC: Duration.Input = '5 seconds';

/** A list's route: it answers the request given, the context's own where none is. */
export type Listed = (c: RequestContext<ApiEnv>, request?: Request) => Response | Promise<Response>;

/** What the query of a watch takes, said in every refusal of one. */
const WATCH_TAKES =
  '`?watch=true` follows the list as server-sent events, with `labelSelector` if you like, and on most lists `resourceVersion` to resume from; `limit` and `continue` page a list and are left out of a watch';

/** Why `c` cannot be watched, or null where it asks a watch rightly of a list that answers a `Table` or not (`table`). */
const refusalOf = (c: RequestContext<ApiEnv>, table: boolean) => {
  const watch = c.req.queries('watch') ?? [];
  if (watch.length !== 1 || watch[0] !== 'true')
    return {
      reason: 'BadRequest',
      message: `watch=${watch.join(',')} is not a watch this list takes: ${WATCH_TAKES}.`,
      details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.watch' }] },
    } satisfies Refusal;
  const paged = (['limit', 'continue'] as const).find((key) => c.req.query(key) !== undefined);
  if (paged !== undefined)
    return {
      reason: 'BadRequest',
      message: `a watch is sent the whole list, so it takes no page: ${WATCH_TAKES}. Send it again without them.`,
      details: { causes: [{ reason: 'FieldValueNotSupported', field: `query.${paged}` }] },
    } satisfies Refusal;
  if ((c.req.queries('resourceVersion') ?? []).length > 1)
    return {
      reason: 'BadRequest',
      message: `a watch resumes from one resourceVersion: send it once. ${WATCH_TAKES}.`,
      details: { causes: [{ reason: 'FieldValueDuplicate', field: 'query.resourceVersion' }] },
    } satisfies Refusal;
  if (!table && acceptsTable(c.req.header('accept')))
    return {
      reason: 'NotAcceptable',
      message: `this list answers no Table, watched or not: send it again without Accept: ${TABLE_ACCEPT}, and each event carries the object.`,
    } satisfies Refusal;
  return null satisfies Refusal | null;
};

/**
 * Where a watch starts, from the `resourceVersion` its query asks (`asked`), whether its list follows the feed (`follows`) and the number
 * the asked word reads as (`version`, `versionAsked`): the list's state whole where none is asked, the feed from that cursor, as
 * asked, for a list that
 * follows it, the keyspace after that revision for any other, or refused before anything is read (`watch-start.contract.ts`).
 * @param asked The resourceVersion the query asks, or undefined where it asks none.
 * @param follows Whether the list follows the feed.
 * @param version The number the asked word reads as (versionAsked), or undefined where it is no version.
 * @public
 */
export const watchStartOf: WatchStartOf = (asked, follows, version) => {
  if (asked === undefined || asked === '') return { kind: 'state' };
  if (follows) return { kind: 'from', cursor: asked };
  if (version === undefined) return { kind: 'refused', reason: 'not-a-version' };
  return { kind: 'since', revision: version };
};

/**
 * A version as a revision of the keyspace writes it: a decimal with no sign and no
 * leading zero, else none.
 * @param text The resourceVersion as asked, or undefined where none is.
 */
const versionAsked = (text: string | undefined) =>
  text !== undefined && /^(0|[1-9][0-9]*)$/.test(text) && Number.isSafeInteger(Number(text)) ? Number(text) : undefined;

/** A read of the list: its objects by key, the objects themselves, and the rows of a `Table` that carry none. */
type Read = {
  readonly versions: Versioned[];
  readonly objects: Map<string, Seen>;
  readonly unnamed: readonly RowSeen[];
  readonly at: number;
};

/** The key an object is watched by: its namespace and its name. */
const keyOf = ({ metadata }: Seen) => `${metadata.namespace ?? ''}/${metadata.name}`;

/**
 * How many objects each page a watch reads its list by asks (`limit`): the most a list answers (`LIST_PAGE`), unless the app's layer gives
 * another, as a test does to see a watch read past one page.
 */
export const WatchPage = Context.Reference<number>('api/WatchPage', { defaultValue: () => LIST_PAGE.most });

/**
 * The list at `url`, read whole through its pages (`pagesOf`), `page` objects each at first: its objects each keyed and versioned as
 * served, so a watch sees every object however many pages the list is. A page the list refuses is answered as it is.
 */
async function readAll(list: Listed, c: RequestContext<ApiEnv>, url: URL, page: number, at: number) {
  const items: Seen[] = [];
  const unnamed: RowSeen[] = [];
  const pages = pagesOf((request) => list(c, request), url, page, c.req.raw.headers);
  let next = await pages.next();
  while (next.done !== true) {
    items.push(...next.value.items);
    unnamed.push(...next.value.unnamed);
    next = await pages.next();
  }
  if (next.value !== undefined) return next.value.refused;
  return {
    versions: items.map((seen) => ({ key: keyOf(seen), version: JSON.stringify([seen.object, seen.row?.cells]) })),
    objects: new Map(items.map((seen) => [keyOf(seen), seen] as const)),
    unnamed,
    at,
  } satisfies Read;
}

/** Where the feed stands, read on the app's runtime: the id of the last line it dropped and of its last row. */
const feedSpan = (c: RequestContext<ApiEnv>) => c.var.runtime.runPromise(Effect.flatMap(FeedDoor, (door) => door.lines.span()));

/** The frames of what changed from `sent` to `now`: ADDED and MODIFIED with the new object, DELETED with the last read's that held it. */
const changedFrames = (sent: Read, now: Read, frames: Framer) =>
  watchChanges(sent.versions, now.versions).flatMap((change) => {
    const seen = change.type === 'DELETED' ? sent.objects.get(change.key) : now.objects.get(change.key);
    return seen === undefined ? [] : [frames.changed(change.type, seen)];
  });

/**
 * What a list that follows the feed rather than reading itself again hands its watch (`follow`): for each line from the row `from`, the
 * object it makes of the list's, if any, with what makes its `Table` of one row, asked only of a watch that sends one, and the id of its
 * row, read on the feed's `beat`. The Event lists' (feed-objects/events-watch.ts).
 */
export type Follow = (
  c: RequestContext<ApiEnv>,
  from: number,
  beat: Duration.Input | undefined,
) => Stream.Stream<
  { readonly followed: { readonly object: WatchedObject; readonly table: () => Table } | undefined; readonly at: number },
  unknown
>;

/** What a line of the feed made of the list, as the watch sends it: nothing, its object, or the row of its `Table` where one is asked. */
const followedSeen = (followed: Stream.Success<ReturnType<Follow>>['followed'], table: boolean) => {
  if (followed === undefined) return [];
  return (table ? rowsSeen(followed.table()).items : [seenOf(followed.object)]) satisfies readonly Seen[];
};

/** What a watch refused before anything is read answers in its `message`: what to send instead. */
const startRefusal = (asked: string) =>
  `resourceVersion ${JSON.stringify(asked)} is no version: send the resourceVersion of the last event or BOOKMARK a watch sent, or the metadata.resourceVersion of a list, as it is`;

/** Why a list that keeps no old versions refuses a `resourceVersion`, and what to send instead. */
const notResumable = (asked: string) =>
  `this list is read again on each change and keeps no old versions yet, so its watch takes no resourceVersion (${JSON.stringify(asked)}): send it again without resourceVersion, and the state is sent whole`;

/** The empty state of a list a watch follows from a row, once a first page of one was answered (its refusal answered as it is). */
async function firstPage(list: Listed, c: RequestContext<ApiEnv>, url: URL, at: number) {
  const asked = new URL(url);
  asked.searchParams.delete('resourceVersion');
  asked.searchParams.set('limit', '1');
  const answer = await list(c, new Request(asked, { headers: c.req.raw.headers }));
  if (!answer.ok) return answer;
  return { versions: [], objects: new Map(), unnamed: [], at } satisfies Read;
}

/**
 * Where a watch of `list` starts and what it holds there (`watchStartOf`): the state read whole, or a list that follows the feed's first
 * page from the cursor asked; or the answer that refuses it before any stream (400, 410, or the list's own).
 */
async function openedAt(c: RequestContext<ApiEnv>, list: Listed, follows: boolean) {
  const resourceVersion = c.req.query('resourceVersion');
  const start = watchStartOf(resourceVersion, follows, versionAsked(resourceVersion));
  if (start.kind === 'refused')
    return answeredWith(
      c,
      new BadRequest({
        message: startRefusal(resourceVersion ?? ''),
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.resourceVersion' }] },
      }),
    );
  if (start.kind === 'since')
    return answeredWith(
      c,
      new BadRequest({
        message: notResumable(resourceVersion ?? ''),
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.resourceVersion' }] },
      }),
    );
  const url = new URL(c.req.url);
  url.searchParams.delete('watch');
  const span = await feedSpan(c);
  const { end } = span;
  let from: number | undefined;
  if (start.kind === 'from') {
    const read = feedCursorRead(start.cursor, span);
    if (read.kind === 'refused')
      return answeredWith(
        c,
        new BadRequest({
          message: `resourceVersion ${JSON.stringify(start.cursor)} is no cursor of the feed: send the resourceVersion of the last event or BOOKMARK a watch sent, or of a list, as it is`,
          details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.resourceVersion' }] },
        }),
      );
    if (read.kind === 'expired')
      return answeredWith(
        c,
        new Gone({
          message: `resourceVersion ${JSON.stringify(start.cursor)} is older than the lines the feed keeps, or of a feed that is gone (the store was rebuilt): watch again without resourceVersion for the state whole`,
        }),
      );
    from = read.id;
  }
  const page = await c.var.runtime.runPromise(WatchPage);
  const initial = from !== undefined ? await firstPage(list, c, url, from) : await readAll(list, c, url, page, end);
  if (initial instanceof Response) return initial;
  return { start, initial, url, page, end };
}

/** How often a watch from a revision reads the keyspace's head for a change, where the app's `Beats.feed` gives none. */
const WATCH_BEAT: Duration.Input = '1 second';

/** The object a DELETED sends where the record that made it is gone: its name and namespace, and the revision that removed it. */
const goneObject = (kind: WatchedKind, change: KindChange) =>
  ({
    apiVersion: API_VERSION,
    kind,
    metadata: {
      name: change.name ?? '',
      ...(change.namespace === null ? {} : { namespace: change.namespace }),
      creationTimestamp: new Date(0).toISOString(),
      resourceVersion: String(change.revision),
    },
  }) satisfies WatchedObject;

/** The revision an object is served at. */
const revisionOf = ({ metadata }: Seen) => Number(metadata.resourceVersion);

/**
 * The frames of `changes`, each object they name sent once as it stands in `read`, in the order of the changes: an object changed after
 * `after` and still in the list as its change says (MODIFIED for each of a namespace's), DELETED the object that is gone. An object the
 * list no longer holds, or holds at a revision the watcher was sent, is sent nothing. A MODIFIED of an object the watcher was never sent
 * is sent ADDED where `known` is all it holds (`holdsAll`), as Kubernetes sends an object that comes into a watch's selection: a run
 * whose record lands a beat before its pass judges it waiting enters a watch of the waiting by a MODIFIED of its row. DELETED is sent
 * for an object this watch sent (`known`, which it keeps up), on any list asked `whole` (no namespace, no selector), or for one the
 * watcher's filter held as of `after` (`heldBefore`).
 * @param kind The kind watched, named by a DELETED's object.
 * @param after The revision the watcher was sent everything up to.
 * @param changes The changes the keyspace replayed after `after`, in order.
 * @param read The list read after the changes, undefined where none was needed.
 * @param known The keys of the objects this watch sent and has not deleted, kept up as frames are made.
 * @param holdsAll Whether `known` is every object the watcher holds: a watch opened from its state whole, never one resumed from a
 *   revision, whose watcher may hold what this watch never sent.
 * @param filter The watch's filter, which says what the watcher held as of `after`.
 * @param frames What makes the frames of the watch's stream.
 */
export const framesOfChanges = (
  kind: WatchedKind,
  after: number,
  changes: readonly KindChange[],
  read: Read | undefined,
  known: SentKeys,
  holdsAll: boolean,
  filter: WatchFilter,
  frames: Framer,
) => {
  const sent = new Set<string>();
  const gone = (change: KindChange) => {
    const held = known.of(change);
    const space = held.length === 0 && !filter.whole ? filter.heldBefore(change) : null;
    const keys =
      held.length > 0
        ? held
        : filter.whole
          ? [`${change.namespace ?? ''}/${change.name ?? ''}`]
          : space === null
            ? []
            : [`${space}/${change.name ?? ''}`];
    return keys.map((key) => {
      known.delete(key);
      const at = key.indexOf('/');
      const space = key.slice(0, at);
      return frames.gone(goneObject(kind, { ...change, namespace: space === '' ? null : space, name: key.slice(at + 1) }));
    });
  };
  return changes.flatMap((change) => {
    if (change.change === 'DELETED') return change.name === null ? [] : gone(change);
    const found = [...(read?.objects.values() ?? [])].filter(
      ({ metadata }) =>
        (change.name === null || metadata.name === change.name) && (change.namespace === null || metadata.namespace === change.namespace),
    );
    if (found.length === 0 && change.name !== null && change.change === 'MODIFIED' && (change.standing || known.of(change).length > 0))
      return gone(change);
    return found.flatMap((seen) => {
      const key = keyOf(seen);
      if (revisionOf(seen) <= after || sent.has(key)) return [];
      sent.add(key);
      const entered = change.change === 'MODIFIED' && holdsAll && !known.has(key);
      known.add(key);
      return [frames.changed(entered ? 'ADDED' : change.change, seen)];
    });
  });
};

/**
 * What a watch's filter says of an object removed or moved since the revision it resumes from: whether the list is asked `whole` (no
 * namespace, no selector), and `heldBefore`, the namespace a change's object stood in as of that revision where the namespace and the label
 * selector the watch asked kept it (so the watcher could hold it), null where they did not, or where the value or a field selector says
 * nothing a watch can judge.
 */
type WatchFilter = { readonly whole: boolean; readonly heldBefore: (change: KindChange) => string | null };

/**
 * The filter of the watch of `kind` on `url`: the namespace its path names, the label selectors of its query, and how an object of the kind
 * reads as of an earlier revision (a card by its record's text, `cardHeld`, a run by its status record's, `runHeld`; any
 * other by the namespace its change names and no labels).
 * @param kind The kind watched.
 * @param url The list's URL, `watch` and `resourceVersion` taken out.
 */
const watchFilterOf = (kind: WatchedKind, url: URL) => {
  const inPath = /\/namespaces\/([^/]+)\//.exec(url.pathname)?.[1];
  const selectors = [...url.searchParams.getAll('labelSelector'), ...url.searchParams.getAll('selector')];
  const whole = inPath === undefined && [...url.searchParams.keys()].every((key) => key === 'limit' || key === 'continue');
  const parsed = parseSelectors(selectors);
  return {
    whole,
    heldBefore: (change) => {
      if (change.was === null || change.name === null || url.searchParams.has('fieldSelector')) return null;
      const described =
        kind === 'Card'
          ? cardHeld(change.name, change.was)
          : kind === 'Run'
            ? runHeld(change.was)
            : { namespace: change.namespace, labels: {} };
      if (described === null || described.namespace === null) return null;
      if (inPath !== undefined && described.namespace !== inPath) return null;
      return selectsLabels(parsed, described.labels) ? described.namespace : null;
    },
  } satisfies WatchFilter;
};

/**
 * The error of a revision the keyspace cannot replay, whether a watch is asked from it or stands at it: 410 where compaction removed it,
 * 400 past the head.
 */
const replayRefused = (refused: 'gone' | 'ahead', revision: number) =>
  refused === 'gone'
    ? new Gone({
        message: `resourceVersion ${revision} is older than the history the store keeps: watch again without resourceVersion for the state whole, and resume from the metadata.resourceVersion of what it sends`,
      })
    : new BadRequest({
        message: `resourceVersion ${revision} is past the store's latest revision: send the resourceVersion of the last event, BOOKMARK or list a watch or a GET sent, as it is`,
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.resourceVersion' }] },
      });

/** A list asked for the objects of these names alone, among those its request selects. */
export type NamedList = (c: RequestContext<ApiEnv>, request: Request, names: readonly string[]) => Response | Promise<Response>;

/** A watch from a revision: the list it is of, how it is asked, and what it has sent. */
type Watching = {
  readonly c: RequestContext<ApiEnv>;
  readonly list: Listed;
  readonly named: NamedList | undefined;
  readonly kind: WatchedKind;
  readonly url: URL;
  readonly page: number;
  readonly known: SentKeys;
  readonly filter: WatchFilter;
  readonly table: boolean;
  readonly frames: Framer;
};

/**
 * What a watch sends as it opens: the revision its BOOKMARK says, and `sends`, which writes what comes before it and answers whether all
 * of it was sent: false where the reader is gone. It fails (`WatchRefused`) where the list refuses it.
 */
type Opening = { readonly at: number; readonly sends: (write: Write, gone: AbortSignal) => Promise<boolean> };

/**
 * The objects `changes` name as the list holds them now: those names alone where the list takes them (`named`) and every change has one,
 * so a change costs what it moved and not the store; else the list whole. The list's refusal as it is.
 */
const changedRead = ({ c, list, named, url, page }: Watching, changes: readonly KindChange[]) => {
  const names = new Set(changes.flatMap((change) => (change.name === null ? [] : [change.name])));
  const all = named === undefined || changes.some((change) => change.name === null);
  return readAll(all ? list : (asked, request = asked.req.raw) => named(asked, request, [...names]), c, url, page, 0);
};

/** How many lists' places of an object too long to answer the app keeps (`ReadMemo.tooLong`), the oldest let go first. */
const TOO_LONG_KEPT = 100;

/**
 * The places past which a list's next object was too long to answer, as the app keeps them, and the word this watch's list has there: a
 * watch asked as a `Table` has its own, since a run too long to answer may well fit as its row.
 */
const tooLongOf = async ({ c, url, table }: Watching) => ({
  places: (await c.var.runtime.runPromise(ReadMemo)).tooLong,
  of: `${table ? 'Table ' : ''}${url.pathname}${url.search}`,
});

/**
 * The refusal of the object a watch of this list last ended at, where the list still refuses it: one object longer than the api answers,
 * past the first page, is met once the stream has begun and ends it with an ERROR, so the next watch of the list asks that object first
 * and is answered its 422 before any stream, rather than sent the same runs and ended again each time its reader opens it. What is kept
 * is only where to look: an object that fits by now, or is gone, is forgotten and the watch opens.
 */
async function stillTooLong(watching: Watching) {
  const { places, of } = await tooLongOf(watching);
  const after = places.get(of);
  if (after === undefined) return undefined;
  const { c, list, url } = watching;
  const answer = await list(c, pageAsked(url, 1, after, c.req.raw.headers));
  if (!answer.ok) return answer;
  places.delete(of);
  return undefined;
}

/** Keeps where this watch's list holds an object too long to answer: past `after`. */
async function tooLongKept(watching: Watching, after: string) {
  const { places, of } = await tooLongOf(watching);
  places.delete(of);
  places.set(of, after);
  for (const oldest of places.keys()) {
    if (places.size <= TOO_LONG_KEPT) return;
    places.delete(oldest);
  }
}

/**
 * A watch opened from its state whole: each object ADDED, a page sent as it is read and only its keys kept, the first read before the
 * stream so the list's refusal keeps its status. A page refused after it ends the stream with an ERROR and no BOOKMARK, its
 * place kept first, so a reader that opens the watch again at once is refused before a stream (`stillTooLong`).
 */
async function stateOpened(watching: Watching) {
  const { c, list, url, page, known, frames } = watching;
  const refused = await stillTooLong(watching);
  if (refused !== undefined) return refused;
  const at = await c.var.runtime.runPromise(kindHead());
  const pages = pagesOf((request) => list(c, request), url, page, c.req.raw.headers);
  const first = await pages.next();
  if (first.done === true && first.value !== undefined) return first.value.refused;
  return {
    at,
    sends: async (write, gone) => {
      let next = first;
      while (next.done !== true) {
        for (const seen of next.value.items) {
          if (gone.aborted) return false;
          known.add(keyOf(seen));
          await write(frames.changed('ADDED', seen));
        }
        for (const row of next.value.unnamed) await write(frames.unnamed(row));
        next = await pages.next();
      }
      if (next.value === undefined) return true;
      const { refused: answer, tooLongAfter } = next.value;
      if (tooLongAfter !== undefined) await tooLongKept(watching, tooLongAfter);
      throw new WatchRefused({ status: await statusAnswered(answer) });
    },
  } satisfies Opening;
}

/** A watch opened from the revision `after`: the objects changed since, read before the stream, or the answer that refuses it. */
async function sinceOpened(watching: Watching, after: number) {
  const { c, kind, known, filter, frames } = watching;
  const replay = await c.var.runtime.runPromise(kindReplay(kind, after));
  if (!('changes' in replay)) return answeredWith(c, replayRefused(replay.refused, after));
  const read = replay.changes.length === 0 ? undefined : await changedRead(watching, replay.changes);
  if (read instanceof Response) return read;
  const changed = framesOfChanges(kind, after, replay.changes, read, known, false, filter, frames);
  return {
    at: replay.head,
    sends: async (write) => {
      for (const frame of changed) await write(frame);
      return true;
    },
  } satisfies Opening;
}

/**
 * What a watch sends once it is open: the head read on every beat, the revisions written since `from` replayed (`changedRead`), and a
 * BOOKMARK every `BOOKMARK_EVERY`. It fails (`WatchRefused`) where the list or the replay refuses, with the Status of the refusal.
 * @param watching The watch.
 * @param from The revision everything up to which was sent.
 * @param holdsAll Whether the watch's reader holds only what this watch sent it.
 * @param write What sends a frame.
 */
const followed = Effect.fnUntraced(function* (watching: Watching, from: number, holdsAll: boolean, write: Write) {
  const { c, kind, known, filter, frames } = watching;
  const state = { at: from };
  const beats = yield* Beats;
  const again = Effect.gen(function* () {
    const head = yield* Effect.promise(() => c.var.runtime.runPromise(kindHead()));
    if (head <= state.at) return;
    const replay = yield* Effect.promise(() => c.var.runtime.runPromise(kindReplay(kind, state.at)));
    if (!('changes' in replay)) return yield* new WatchRefused({ status: statusOfRefused(replayRefused(replay.refused, state.at)) });
    const read = replay.changes.length === 0 ? undefined : yield* Effect.promise(() => changedRead(watching, replay.changes));
    if (read instanceof Response) return yield* new WatchRefused({ status: yield* Effect.promise(() => statusAnswered(read)) });
    const changed = framesOfChanges(kind, state.at, replay.changes, read, known, holdsAll, filter, frames);
    state.at = replay.head;
    for (const frame of changed) yield* Effect.promise(() => write(frame));
  });
  const changes = Stream.tick(beats.feed ?? WATCH_BEAT).pipe(
    Stream.mapEffect(() => again),
    Stream.map(() => null),
  );
  const bookmarks = Stream.tick(BOOKMARK_EVERY).pipe(
    Stream.drop(1),
    Stream.map(() => bookmarkOf(kind, String(state.at))),
  );
  return yield* Stream.merge(changes, bookmarks, { haltStrategy: 'left' }).pipe(
    Stream.runForEach((frame) => (frame === null ? Effect.void : Effect.promise(() => write(frame)))),
  );
});

/**
 * The watch of a list whose kind the keyspace watches: without `resourceVersion` the state whole, each object ADDED, then a BOOKMARK at
 * the head read before it (`stateOpened`); with one, the objects that changed after that revision (`kindReplay`) and a BOOKMARK at the
 * head the replay held to (`sinceOpened`), refused 410 where compaction removed the revision and 400 where it is past the head. It then
 * reads the head on every beat and replays the revisions written since (`followed`), so what the keyspace holds loses no change however
 * many a beat holds; a revision compacted away under a watch ends the stream with an ERROR of 410 and the reader asks again.
 */
async function revisionWatch(c: RequestContext<ApiEnv>, list: Listed, kind: WatchedKind, named: NamedList | undefined) {
  const resourceVersion = c.req.query('resourceVersion');
  const start = watchStartOf(resourceVersion, false, versionAsked(resourceVersion));
  if (start.kind === 'refused')
    return answeredWith(
      c,
      new BadRequest({
        message: startRefusal(resourceVersion ?? ''),
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.resourceVersion' }] },
      }),
    );
  const url = new URL(c.req.url);
  url.searchParams.delete('watch');
  url.searchParams.delete('resourceVersion');
  const page = await c.var.runtime.runPromise(WatchPage);
  const table = acceptsTable(c.req.header('accept'));
  const filter = watchFilterOf(kind, url);
  const watching: Watching = { c, list, named, kind, url, page, known: sentKeys(), filter, table, frames: framer(table) };
  const opened = await (start.kind === 'since' ? sinceOpened(watching, start.revision) : stateOpened(watching));
  if (opened instanceof Response) return opened;
  return watchStreamed(c, async (write, gone) => {
    if (!(await opened.sends(write, gone))) return;
    await write(bookmarkOf(kind, String(opened.at)));
    exitTaken(await c.var.runtime.runPromiseExit(followed(watching, opened.at, start.kind === 'state', write), { signal: gone }));
  });
}

/**
 * The watch of a list that is read again: the state whole, or a list that follows the feed from the byte asked, then each change sent as
 * the list's reads and the feed's lines say it.
 */
async function readAgainWatch(c: RequestContext<ApiEnv>, list: Listed, kind: string, follow: Follow | undefined) {
  const opened = await openedAt(c, list, follow !== undefined);
  if (opened instanceof Response) return opened;
  const { start, initial, url, page, end } = opened;
  const table = acceptsTable(c.req.header('accept'));
  const frames = framer(table);
  return watchStreamed(c, async (send, gone) => {
    const write = (frame: { data: string }) => Effect.promise(() => send(frame));
    const state = { sent: initial, at: initial.at };
    if (start.kind === 'state') {
      for (const seen of initial.objects.values()) await send(frames.changed('ADDED', seen));
      for (const row of initial.unnamed) await send(frames.unnamed(row));
      await send(feedBookmarkOf(kind, initial.at));
    }
    const caughtUp = { due: start.kind === 'from' && initial.at < end };
    if (start.kind === 'from' && !caughtUp.due) await send(feedBookmarkOf(kind, initial.at));
    const again = Effect.gen(function* () {
      const now = yield* Effect.promise(() => feedSpan(c).then((now) => readAll(list, c, url, page, now.end)));
      if (now instanceof Response) return yield* new WatchRefused({ status: yield* Effect.promise(() => statusAnswered(now)) });
      const changed = changedFrames(state.sent, now, frames);
      state.sent = now;
      state.at = now.at;
      for (const frame of changed) yield* write(frame);
      yield* Effect.sleep(WATCH_SETTLE);
    });
    const watched = Effect.gen(function* () {
      const beats = yield* Beats;
      const lines = followFeed(initial.at, beats.feed === undefined ? {} : { beat: beats.feed }).pipe(
        Stream.filter((f) => f.kind === 'line'),
        Stream.map(() => 'line' as const),
      );
      const resync = Stream.tick(beats.watch ?? WATCH_RESYNC).pipe(
        Stream.drop(1),
        Stream.map(() => 'resync' as const),
      );
      const sentKeys = new Set(initial.objects.keys());
      const reads =
        follow === undefined
          ? Stream.merge(lines, resync).pipe(
              Stream.buffer({ capacity: 1, strategy: 'sliding' }),
              Stream.mapEffect(() => again),
              Stream.map(() => null),
            )
          : follow(c, initial.at, beats.feed).pipe(
              Stream.mapEffect(({ followed, at: after }) =>
                Effect.gen(function* () {
                  state.at = after;
                  for (const seen of followedSeen(followed, table)) {
                    if (sentKeys.has(keyOf(seen))) continue;
                    sentKeys.add(keyOf(seen));
                    yield* write(frames.changed('ADDED', seen));
                  }
                  if (caughtUp.due && after >= end) {
                    caughtUp.due = false;
                    yield* write(feedBookmarkOf(kind, after));
                  }
                  return null;
                }),
              ),
            );
      const bookmarks = Stream.tick(BOOKMARK_EVERY).pipe(
        Stream.drop(1),
        Stream.map(() => feedBookmarkOf(kind, state.at)),
      );
      return yield* Stream.merge(reads, bookmarks, { haltStrategy: 'left' }).pipe(
        Stream.runForEach((frame) => (frame === null ? Effect.void : write(frame))),
      );
    });
    exitTaken(await c.var.runtime.runPromiseExit(watched, { signal: gone }));
  });
}

/** The refusal of a watch of a list whose endpoint takes none: it names what to do instead. */
const notWatched = (path: string) =>
  new BadRequest({
    details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.watch' }] },
    message: `${path} cannot be watched: leave watch out, and list it again when you want to know what changed`,
  });

/**
 * `list` watched: without `watch` (or with `watch=false`) the request handed on as it is; with `watch=true` the stream above; any other
 * `watch`, or `limit` or `continue` beside it, refused 400 before anything is read. Given `follow`, a list whose objects are
 * the feed's own lines: after the initial state each line the list keeps is sent ADDED as it is followed, once, and the list is never
 * read again. A `resourceVersion` asked is read by
 * `watchStartOf`: of a list that follows the feed, the watch starts at that cursor and sends no state (a cursor of the feed of
 * before, older than the lines the feed keeps or past its end, refused 410, Kubernetes' expired one,
 * and a word that is no cursor 400; the list's own refusals answered from a first page of one); of
 * a kind the keyspace watches, a revision (`revisionWatch`: 410 past the compaction window, 400 past the head); of any other list, or a
 * word that is no number, refused 400. Such a watch sends a BOOKMARK once it has sent every line written before it
 * opened (at once where none was), as the initial state's BOOKMARK ends what a reader was sent of what was there already: a reader
 * that resumes counts what it missed by it.
 * Given `named`, a change is read by the names it says, never the list whole.
 * @param list The list's handler, which answers a request that is no watch and gives each read of one.
 * @param of The kind of the list's objects, whether the list answers a `Table`, whether it can be watched at all, and
 *   `follow` or `named` where the list has one.
 */
export const watchable =
  (
    list: Listed,
    of: { readonly kind: string; readonly table: boolean; readonly watched: boolean; readonly follow?: Follow; readonly named?: NamedList },
  ) =>
  async (c: RequestContext<ApiEnv>) => {
    const asked = c.req.query('watch');
    if (asked === undefined || asked === 'false') return list(c);
    const refused = refusalOf(c, of.table);
    if (refused !== null) return answeredWith(c, declaredAs([BadRequest, NotAcceptable], refused));
    if (!of.watched) return answeredWith(c, notWatched(new URL(c.req.url).pathname));
    if (isWatchedKind(of.kind)) return revisionWatch(c, list, of.kind, of.named);
    return readAgainWatch(c, list, of.kind, of.follow);
  };
