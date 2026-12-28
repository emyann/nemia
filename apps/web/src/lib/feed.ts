import type { QueryKey } from '@tanstack/react-query';
import { Option, Schema } from 'effect';
import { FeedStreamAsked, FeedStreamLine, FeedStreamUnreadable } from 'objects';
import type { FeedSignal } from '../../contracts/feed-move.contract.ts';
import type { FeedStatus } from './feedStatus.ts';
import { feedMove } from './feedMove.ts';
import { END_GRACE_MS, type Frames, type StreamLike } from './follow.ts';

/**
 * What the feed's stream names each event, as the api's `feedEventOf` does: the store's pause put or lifted, a daemon that took the
 * store, a factory's upgrade conflicts pending or settled, a proposal filed, answered or applied, a step's word, a run gone from the store,
 * or a run's own word.
 */
type FeedEvent = 'run' | 'step' | 'removed' | 'daemon' | 'store' | 'factory' | 'proposal';

/** The events of the feed that are no run's: a daemon's, the store's, a factory's and a proposal's name none. */
type StandingEvent = 'daemon' | 'store' | 'factory' | 'proposal';

/** The events of the feed that are a run's, each line naming the run it is about. */
type RunEvent = Exclude<FeedEvent, StandingEvent>;

/** How often what the feed answers for is read all the same while its stream is open: a slow fallback, in case an event is ever missed. */
export const FALLBACK_MS = 60_000;

/** How long after the stream was refused, or reopened and refused again, it is opened again. */
export const REOPEN_MS = 5_000;

/**
 * How often a burst of lines is read at most: the lines that arrive within this of the last read are gathered and read once, when it is
 * up. A line after a quiet `FLUSH_MS` is read on the next frame.
 */
export const FLUSH_MS = 1_000;

/**
 * The queries an event of the feed can change, each to be invalidated as `filterOf` says: exactly, never by prefix, but the light answer's,
 * the finished runs', a run's steps' and the inbox's — `['runs', id, 'decision', stamp]` is keyed by the state it answers for, and read
 * again under a key of its own when the run's record moves (`decisionQuery`).
 *
 * A step's word moves the run's record, its row in the list, the light answer the frame reads and the pages of the finished runs, and
 * the inbox: a card started shows its run's phase, which a step moves — to `waiting` on a person, say — and the feed carries no card
 * events. A run's own word does that, and moves what counts against the cap, and may be a queued card started. A run removed is gone
 * from the list and from the cap, and frees the card it was started from, and its record is read again too: the read that finds none is
 * how a page open on the run learns it is gone (`readGone`).
 *
 * A run's object (`['runs', id]`) is read again on each of them. A step's tries and told (`['runs', id, 'steps', …]`) are keyed by the
 * step's state in the object (`stepStamp`), so a step's event, which moves that state, never names them; a run's own event and a removal
 * read every one of them again, by prefix: a change to a try that moves no step — its files pruned at the command line — is said by a
 * run's event.
 *
 * And every event reads again whether a daemon ticks the store (`daemonQuery`): a line on the feed is written by a tick, the
 * daemon's, so a daemon started while the board says none does is seen on its first line, not on the fallback a minute later. A
 * daemon's own line is that first line, and reads the daemon's standing alone: it names no run, and moves no run's record.
 *
 * The store's line — its pause put or lifted, said by the tick that read it — reads the pause again, and what a pause at once
 * would stop, and the daemon's standing as every tick's line does: it names no run either. The pause's own poll (`pauseQuery`) stays as
 * the fallback.
 *
 * A factory's line — its upgrade's conflicts pending or settled — reads the factories again, whose conditions say it, and the daemon's
 * standing: it names no run.
 *
 * A proposal's line — it was filed, answered, applied, or was not applied — reads every factory's proposals again, those that wait among
 * them, and each proposal read whole, and the daemon's standing.
 * @param event The event the line arrived as: a daemon's, the store's, a factory's or a proposal's, which names no run.
 */
export function keysOf(event: StandingEvent): QueryKey[];
/**
 * The queries a run's event of the feed can change: the run's own keys among them.
 * @param event The event the line arrived as: a run's word, a step's or a run removed.
 * @param run The id of the run the line names.
 */
export function keysOf(event: RunEvent, run: string): QueryKey[];
/**
 * The queries an event of the feed can change, either kind.
 * @param event The event the line arrived as.
 * @param run The id of the run the line names, for a run's event; undefined for a daemon's, the store's, a factory's and a proposal's.
 */
export function keysOf(event: FeedEvent, run?: string) {
  switch (event) {
    case 'daemon':
      return [['daemon']];
    case 'store':
      return [['pause'], ['pause', 'now'], ['daemon']];
    case 'factory':
      return [['factories'], ['daemon']];
    case 'proposal':
      return [[PROPOSALS], [PROPOSAL], ['daemon']];
    case 'step':
      return [['runs'], ['runs-open'], ['runs-finished'], ['runs', run], [INBOX], ['daemon']];
    case 'run':
      return [['runs'], ['runs-open'], ['runs-finished'], ['runs', run], ['runs', run, STEPS], ['ceilings'], [INBOX], ['daemon']];
    case 'removed':
      return [['runs'], ['runs-open'], ['runs-finished'], ['runs', run], ['runs', run, STEPS], ['ceilings'], [INBOX], ['daemon']];
  }
}

/** The third word of every key of a step's sub-resources (`stepTriesQuery`, `stepToldQuery`): it stands for each step's, at each stamp. */
const STEPS = 'steps';

/**
 * The key of the frame's RunList of the runs not finished for every factory (`openRunsQuery`), which stands for the one of each factory,
 * keyed under it.
 */
const OPEN = 'runs-open';

/**
 * The first word of every key of a page of the finished runs' RunList (`finishedRunsQuery`): it stands for each factory's every page, from
 * whichever token.
 */
const FINISHED = 'runs-finished';

/**
 * The first word of every read of the inbox (`factoryInboxQuery`, `inboxPageQuery`, `chainsQuery`, a card's page): it stands for each of
 * them.
 */
const INBOX = 'inbox';

/** The first word of every key of a factory's proposals (`proposalsKey`): it stands for each factory's, and those that wait. */
const PROPOSALS = 'proposals';

/** The first word of every key of one proposal read whole (`proposalKey`): it stands for each. */
const PROPOSAL = 'proposal';

/** The keys of one word that stand for every key under them. */
const PREFIXES: ReadonlySet<unknown> = new Set([OPEN, FINISHED, INBOX, PROPOSALS, PROPOSAL]);

/**
 * How a key an event or a write names is invalidated: exactly, for every key but the light answer's, the finished runs', the inbox's, the
 * proposals' and a run's steps' (`['runs', id, 'steps']`), each of which stands for every key under it — a factory's own answer and each
 * page move with every run's, every read of the inbox with its started cards' runs, every read of a proposal with a proposal's line, and
 * every stamp of each step's tries and told with a run's event, and the feed names no factory, no page, no selector, no card and no stamp.
 * @param queryKey The key to invalidate.
 */
export const filterOf = (queryKey: QueryKey) => ({
  queryKey,
  exact: !((queryKey.length === 1 && PREFIXES.has(queryKey[0])) || (queryKey.length === 3 && queryKey[2] === STEPS)),
});

/**
 * Whether a query is one the board polls at `pace`, and reads again when the stream goes down: what the feed says — the runs, the light
 * answer and a factory's, every page of the finished runs, a run's record, and the cap — and whether a daemon ticks the store
 * (`daemonQuery`), which every event reads again but none can say is gone.
 * @param key The query's key.
 */
export const polled = (key: QueryKey) =>
  (key.length === 1 && (key[0] === 'runs' || key[0] === OPEN || key[0] === 'ceilings' || key[0] === 'daemon')) ||
  (key.length === 2 && (key[0] === 'runs' || key[0] === OPEN) && typeof key[1] === 'string') ||
  key[0] === FINISHED;

/** Where the feed stands now: one stream a page, so one copy, written by `moveFeed` alone. */
let feed: FeedStatus = 'connecting';

/** The listeners told where the feed stands each time it moves. */
const watchers = new Set<() => void>();

/**
 * Moves the feed's status as `feedMove` decides, and tells the watchers where it changes. The one writer of the status.
 * @param signal What the stream tells the feed.
 * @param ending Whether a cut feed's response is ending, its stream about to be replaced.
 */
function moveFeed(signal: FeedSignal, ending: boolean) {
  const move = feedMove(feed, signal, ending);
  const changed = move.to !== feed;
  feed = move.to;
  if (changed) for (const watcher of watchers) watcher();
  return move.reread;
}

/** Where the feed stands now. */
export const feedNow = () => feed;

/**
 * Tells `listener` each time the feed's status moves.
 * @param listener What is called on a move.
 * @returns What stops the telling.
 */
export function subscribeFeed(listener: () => void) {
  watchers.add(listener);
  return () => void watchers.delete(listener);
}

/**
 * What each status of the feed means for the page's reads: whether the stream carries them (so they slow to the fallback). Whether they
 * are read at once on a move is the move's (`feedMove`): never on the first open.
 */
const FEED_READS: Record<FeedStatus, { followed: boolean }> = {
  connecting: { followed: false },
  open: { followed: true },
  down: { followed: false },
};

/**
 * How often a polled query is read: `fast` while the feed is not followed, and `FALLBACK_MS` while it is. A query's `refetchInterval`.
 * @param fast How often the query is read while the feed is not followed, in ms.
 */
export const pace = (fast: number) => (FEED_READS[feed].followed ? FALLBACK_MS : fast);

/**
 * Where a stream of the feed opens: after an event this page was already sent, or at the feed's end. The board holds no history of the
 * feed — every query it reads is read fresh, and a line only says which to read again — so a stream that resumes nothing starts at the
 * end rather than replay the whole of it.
 */
export type FeedStart = 'end' | { after: string };

/** Where a stream opens for a page that was last sent the event `after`, or none: a cursor resumes, and nothing to resume is the end. */
const startAt = (after: string | undefined) => (after === undefined ? 'end' : { after });

/** What `followFeed` tells the page: the queries to read again, and when to read every polled one again (`reread`). */
export type FeedSink = { invalidate: (keys: QueryKey[]) => void; reread: () => void };

/** The timers `followFeed` sets: the browser's, or a test's own. */
type Timers = {
  set: (f: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clear: (t: ReturnType<typeof setTimeout>) => void;
};

const browserTimers: Timers = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) };

/** Decodes a line event's data by `objects`' `FeedStreamLine`, none where it does not. */
const lineOf = Schema.decodeUnknownOption(Schema.fromJsonString(FeedStreamLine));

/** The run an `asked` event says a person asked something of, decoded by `objects`' `FeedStreamAsked`: none where it does not decode. */
const askedRunOf = (data: string) => Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(FeedStreamAsked))(data))?.run;

/** Whether an `unreadable` event says the api reads again, decoded by `objects`' `FeedStreamUnreadable`: none where it does not decode. */
const retryingOf = (data: string) =>
  Option.getOrUndefined(Schema.decodeUnknownOption(Schema.fromJsonString(FeedStreamUnreadable))(data))?.retrying;

/**
 * The queries a line of the feed moves, read off the event it arrived as and the line, decoded (`lineOf`): a daemon's line names no run
 * and moves the daemon's standing alone, the store's its pause; a run's event whose line names no run moves nothing, since every key of
 * one is keyed by the run. None where the line does not decode.
 */
const keysFor = (event: FeedEvent, data: string) => {
  const line = Option.getOrUndefined(lineOf(data));
  if (line === undefined) return undefined;
  if (event === 'daemon' || event === 'store' || event === 'factory' || event === 'proposal') return keysOf(event);
  return line.run !== undefined ? keysOf(event, line.run) : [];
};

/** `EventSource.CLOSED`, named here so a stream can be followed where there is no EventSource. */
const CLOSED = 2;

/**
 * How the keys the lines of the feed move are read again: the keys that arrive together once, on a frame, and a burst no more than once
 * every `FLUSH_MS` — the lines that come within that of a read are gathered and read together, once, when it is up, so a page whose
 * reads are heavy reads once a second however fast the lines come.
 *
 * @param sink what the keys are handed to
 * @param frames the frames a read waits for
 * @param timers the timers the gathering second is kept by
 * @returns `arrive`, given a line's keys, and `stop`, which cancels the frame and the second still pending
 */
const gathered = (sink: FeedSink, frames: Frames, timers: Timers) => {
  const arrived = new Map<string, QueryKey>();
  let frame = 0;
  let gathering: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    frame = 0;
    const keys = [...arrived.values()];
    arrived.clear();
    if (!keys.length) return;
    sink.invalidate(keys);
    gathering = timers.set(() => {
      gathering = undefined;
      flush();
    }, FLUSH_MS);
  };
  return {
    arrive: (keys: QueryKey[]) => {
      for (const key of keys) arrived.set(JSON.stringify(key), key);
      if (gathering === undefined) frame ||= frames.request(flush);
    },
    stop: () => {
      if (frame) frames.cancel(frame);
      if (gathering !== undefined) timers.clear(gathering);
    },
  };
};

/**
 * The workflow feed followed (`GET /api/feed/stream`), apart from React, so it is tested without a browser: `useFeed` opens the stream and
 * hands its invalidations to the query client. `open(start)` opens one, from the cursor after an event it was sent, or at the feed's end
 * (`startAt`): every stream that resumes nothing starts at the end, since the board holds no history of the feed.
 * The keys of the events that arrive together are invalidated once, on a frame, and a burst no more than once every `FLUSH_MS`: the lines
 * that arrive within that of the last read are gathered and read together, once, when it is up, so a page whose reads are heavy reads
 * once a second however fast the lines come.
 *
 * A dropped connection is the EventSource's own to resume: it reconnects with the id of the last event it was sent, and misses nothing.
 * One the api refused — or a proxy's 5xx while the api restarts — is closed for good by the EventSource, and opened again here after
 * `REOPEN_MS` from the last event's id; if that is refused too, before it ever opened, from the end, since a cursor the api refuses (a
 * 400) cannot be told apart from an api that is not there. A read the api failed and tries again every second (`unreadable`, `retrying`) is
 * said `down` and still followed, and `open` again once the api says `readable`. A feed cut under the stream's cursor is said once
 * (`unreadable`, not `retrying`) and the api ends the response: closed then, on the `error` fired as the response ends, or after
 * `END_GRACE_MS` — never on the event itself, which aborts a request answered in full (`follow`) — and opened again from the end.
 * A listener of a stream closed and replaced does nothing with what that stream still dispatches.
 * An `asked` event, a person's ask of a run before the run picks it up, reads the run again as a step's line does; it is no line, and moves
 * no cursor.
 * An event whose data does not decode by `objects`' schema of it (`FeedStreamLine`, `FeedStreamUnreadable`) is left out, as an event
 * of a name it does not listen to is.
 *
 * Returns what stops following.
 * @param open Opens a stream of the feed from where it starts: after an event it was sent, or at the feed's end.
 * @param sink What the page is told: the queries to read again, and when every polled query is read again: where the feed goes down, or
 * opens again after a drop, never on the first open.
 * @param frames The frames a read of the gathered keys waits for.
 * @param timers The timers the reopening, the grace and the gathering are kept by: the browser's by default, or a test's own.
 */
export function followFeed(open: (start: FeedStart) => StreamLike, sink: FeedSink, frames: Frames, timers: Timers = browserTimers) {
  let stream: StreamLike;
  let stopped = false;
  let last: string | undefined;
  let opened = false;
  let fromCursor = false;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let reopening: ReturnType<typeof setTimeout> | undefined;
  const say = (signal: FeedSignal) => {
    if (moveFeed(signal, grace !== undefined)) sink.reread();
  };

  const reads = gathered(sink, frames, timers);

  const connect = (after: string | undefined) => {
    opened = false;
    fromCursor = after !== undefined;
    grace = undefined;
    const s = open(startAt(after));
    stream = s;
    const current = () => !stopped && stream === s;
    const read = (event: FeedEvent) => (message: MessageEvent) => {
      const keys = keysFor(event, message.data);
      if (!current() || keys === undefined) return;
      if (message.lastEventId) last = message.lastEventId;
      if (keys.length) reads.arrive(keys);
    };
    for (const event of ['run', 'step', 'removed', 'daemon', 'store', 'factory', 'proposal'] as const)
      s.addEventListener(event, read(event));
    s.addEventListener('asked', (message) => {
      const run = askedRunOf(message.data);
      if (current() && run !== undefined) reads.arrive(keysOf('step', run));
    });
    s.addEventListener('open', () => {
      if (!current()) return;
      opened = true;
      say('opened');
    });
    s.addEventListener('unreadable', (message) => {
      const retrying = retryingOf(message.data);
      if (!current() || retrying === undefined) return;
      say('unreadable');
      if (!retrying) grace ??= timers.set(again, END_GRACE_MS);
    });
    s.addEventListener('readable', () => {
      if (current()) say('readable');
    });
    s.addEventListener('error', () => {
      if (!current()) return;
      const ending = grace !== undefined;
      say('failed');
      if (ending) {
        again();
        return;
      }
      if (s.readyState === CLOSED) {
        if (fromCursor && !opened) last = undefined;
        reopening = timers.set(() => {
          reopening = undefined;
          connect(last);
        }, REOPEN_MS);
      }
    });
  };
  const again = () => {
    if (grace !== undefined) timers.clear(grace);
    stream.close();
    last = undefined;
    if (!stopped) connect(undefined);
  };

  say('begin');
  connect(undefined);
  return () => {
    stopped = true;
    if (grace !== undefined) timers.clear(grace);
    if (reopening !== undefined) timers.clear(reopening);
    reads.stop();
    stream.close();
    say('stopped');
  };
}
