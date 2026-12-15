/**
 * A chat with a long-lived task, read and written as the board asks: its history a page at a time with where the task is
 * (`chatHistory`), the same followed from a stream's cursor (`followChat`), the person's words put in the outbox (`chatSay`), their read
 * mark moved (`chatRead`) and the turn it is answering stopped (`chatStop`). A read projects from the task's record, its transcripts and
 * the chat's files (`projectChat`).
 *
 * **A follower lists once, then folds what moves.** `followChat` reads the whole record once from the reader's cursor, as a
 * list-then-watch does, then holds the sources in memory and re-reads only what changed: the task's session through the follow its
 * caller shares between every reader of it (its events appended by id, its view read again when its state or attempt moves), the
 * chat's own files when the folder's sizes or times move, and the runs that wait on the person when a run's line reaches the feed. It
 * stays level-triggered: the files and the runtime are the record and the reader carries only its cursor, so a reader that joins or
 * rejoins lists from it. Where the follow is refused or ends (her session ended, a harness that cannot follow), it reads the record on a
 * beat, the last session's transcript from the runtime's cursor, and asks for the follow again each beat.
 *
 * A verb: it reaches the runtime through the client, and is the one writer of the outbox, of the read mark and of the stops.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Duration, Effect, Exit, Stream } from 'effect';
import { EngineService, asked, tried, type Engine, type TranscriptEvent } from '../runtime-client.ts';
import { isRunLine } from '../feed/index.ts';
import { FeedDoor } from '../feed/feed.store.ts';
import { followFeed } from '../feed/feed.verb.ts';
import { writesPublished } from '../pace/pace.store.ts';
import type { StepMoment } from '../following/following.ts';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { informerMemo, type InformerMemo } from '../rest/informer.verb.ts';
import { kindOf } from '../run-state/run-state.ts';
import { runsSummarized } from '../summary/summary.verb.ts';
import {
  appendAnswer,
  appendOutbox,
  appendStop,
  chatDir,
  readAnswers,
  readAsks,
  readAsksClosed,
  readDelivered,
  readOutbox,
  readReadMark,
  readStops,
  writeReadMark,
} from './chat.store.ts';
import {
  answerFor,
  CHAT_TEXT_MAX,
  changedSince,
  chatCursor,
  chatPage,
  cursorOf,
  presenceOf,
  projectChat,
  readChatCursor,
  sourcesAt,
  fromRefusal,
  offsetAfter,
  spanned,
  speakerRefusal,
  stepSpeaker,
  withEvents,
  type ChatEvent,
  type ChatSession,
  type ChatSources,
  type AskAnswer,
  type AskPick,
  type OutboxEntry,
  type Presence,
  type ReadMark,
  type SourceStop,
  type Speaker,
  type TaskSpan,
} from './chat.ts';
import type { ProposalCaller } from '../caller/index.ts';

/**
 * Which chat: the tasks of the long-lived agent it is with, oldest first, each continuing the last's session, the last its current one
 * (none while none was named); the folder its files are kept in; and whether a message to it starts its agent where no task is open
 * (`wakes`), and why not where it does not (`whyNot`).
 */
export type ChatPlace = {
  readonly tasks: readonly string[];
  readonly dir: string;
  readonly wakes: boolean;
  readonly whyNot: string | null;
};

/**
 * How the runs that wait on the person are read, as the board's list reads them: the informer its caller keeps, a fresh one for a
 * caller that keeps none; the store and whether to verify them are the program's (`StoreRoot`, `StoreConfig`).
 */
export type ChatReads = {
  readonly runs?: InformerMemo;
};

/** A page of history: its events, oldest first, the id to ask `before` for the page older, the stream's cursor, and the presence. */
export type ChatHistory = { events: ChatEvent[]; before: string | null; cursor: string; presence: Presence };

/** What changed since a cursor: the events new or changed, the cursor after them, and the presence. */
export type ChatChanges = { events: ChatEvent[]; cursor: string; presence: Presence };

/** One attempt of the task `task` as the chat numbers it, past `offset`, its events, or none where its harness keeps no transcript. */
const sessionOf = (task: string, attempt: { n: number; startedAt: string }, offset: number) =>
  Effect.gen(function* () {
    const e = yield* EngineService;
    const read = yield* asked(
      'transcript',
      e
        .transcript(task, undefined, { attempt: attempt.n })
        .pipe(Effect.catchTag('TranscriptRefused', () => Effect.succeed({ events: [] }))),
    );
    return {
      attempt: offset + attempt.n,
      startedAt: attempt.startedAt,
      events: read.events,
      ...('cursor' in read ? { cursor: read.cursor } : {}),
    } satisfies ChatSession;
  });

/** The chat's own files at `place`, as their files keep them. */
const filesNow = (place: ChatPlace) => ({
  outbox: readOutbox(place.dir),
  delivered: readDelivered(place.dir),
  stops: readStops(place.dir),
  asks: readAsks(place.dir),
  answers: readAnswers(place.dir),
  closed: readAsksClosed(place.dir),
});

/** The chat's own files, as their files keep them. */
type Files = ReturnType<typeof filesNow>;

/** The chat's own files at `place`, read now. */
const filesOf = (place: ChatPlace) => tried(() => filesNow(place));

/** What a chat is projected from with the files numbered across its tasks (`spanned`). */
const joined = (sources: ChatSources, spans: readonly TaskSpan[], files: Files) =>
  ({
    ...sources,
    ...files,
    ...spanned(spans, files.delivered, files.stops),
  }) satisfies ChatSources;

/**
 * What the chat at `place` is projected from, read now: each filed task's sessions, numbered across its tasks, and the words said to
 * them; the chat's files; and its current task's phase, null where it is not filed. Beside it, the tasks as the chat spans them and the
 * files as kept.
 */
const listed = (place: ChatPlace) =>
  Effect.gen(function* () {
    const e = yield* EngineService;
    const files = yield* filesOf(place);
    const spans: TaskSpan[] = [];
    const sessions: ChatSession[] = [];
    let phase: ChatSources['phase'] = null;
    for (const task of place.tasks) {
      const view = yield* asked('view', e.view(task));
      phase = view.state.filedAt ? view.phase : null;
      if (!view.state.filedAt) continue;
      const offset = offsetAfter(spans.at(-1));
      sessions.push(...(yield* Effect.forEach(view.state.attempts, (a) => sessionOf(task, a, offset), { concurrency: 4 })));
      spans.push({ task, offset, attempts: view.state.attempts.map((a) => a.n), said: view.state.said });
    }
    const empty: ChatSources = { sessions, said: [], ...files, phase };
    return { sources: joined(empty, spans, files), spans, files };
  });

/** What the chat at `place` is projected from, read now. */
const sourcesOf = (place: ChatPlace) => Effect.map(listed(place), (read) => read.sources);

/** How many runs wait on the person across every factory, as the board's list counts them (`kindOf`). */
const waitingNow = (reads: ChatReads) =>
  Effect.gen(function* () {
    const e = yield* EngineService;
    const runs = yield* runsSummarized(e, {
      home: yield* StoreRoot,
      memo: reads.runs ?? informerMemo(),
      verify: yield* setting('verifyRest'),
    });
    return runs.filter((run) => kindOf(run) === 'waiting').length;
  });

/** Where the task is, off its sources and their projection. */
const presenceNow = (place: ChatPlace, sources: ChatSources, events: readonly ChatEvent[], reads: ChatReads) =>
  Effect.gen(function* () {
    const mark = yield* tried(() => readReadMark(place.dir));
    return presenceOf(sources.phase ?? undefined, yield* waitingNow(reads), events, mark, place.wakes, place.whyNot);
  });

/**
 * A page of the chat at `place`: the `limit` events before the event `before`, or the last ones, with the cursor a stream resumes from
 * and the presence. Refused (`Invalid`) as `chatPage` refuses.
 */
export const chatHistory = Effect.fn('chatHistory')(function* (
  place: ChatPlace,
  page: { readonly before?: string; readonly limit?: number } = {},
  reads: ChatReads = {},
) {
  const sources = yield* sourcesOf(place);
  const events = projectChat(sources);
  const { events: shown, before } = yield* tried(() => chatPage(events, page.before, page.limit));
  const presence = yield* presenceNow(place, sources, events, reads);
  return { events: shown, before, cursor: chatCursor(cursorOf(sources)), presence } satisfies ChatHistory;
});

/** A moment of a task's session as a follow shared between readers hands it (`followTask`), or `ended` where its upstream failed. */
export type ChatFollowed = StepMoment<TranscriptEvent> | { kind: 'ended'; error: string };

/**
 * The follow of the task `taskId` a reader rides: the caller's, shared between every reader of the task, which runs `caught` — what the
 * reader has not read of the session yet — once it has joined, and hands it before the moments that come after.
 */
export type ChatFollow = (taskId: string, caught: Effect.Effect<ChatFollowed | undefined>) => Stream.Stream<ChatFollowed>;

/** What a follower of the chat is sent once it has listed: what changed, or that the chat could not be read, or that it can again. */
export type ChatSent = { kind: 'changes'; changes: ChatChanges } | { kind: 'unreadable'; error: string } | { kind: 'readable' };

/** How often a follower looks at the sizes and times of the chat's files, to read those that moved (`followChat`). */
export const FILES_CHECK_MS = 1000;

/** How often a follower reads the record again where no follow of the session can be had (`followChat`), unless its caller gives one. */
export const RECORD_BEAT_MS = 2000;

/** The chat folder's files at `place` as their names, sizes and times: what moves when one is written. */
const filesStamp = (place: ChatPlace) => {
  const dir = chatDir(place.dir);
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
  return names
    .map((name) => {
      const st = fs.statSync(path.join(dir, name), { throwIfNoEntry: false });
      return st ? `${name}:${st.size}:${st.mtimeMs}` : name;
    })
    .join('|');
};

/** The words of a failure's cause. */
const wordsOfCause = (cause: Cause.Cause<unknown>) => {
  const err = Cause.squash(cause);
  return err instanceof Error ? err.message : String(err);
};

/** What moves a follower to read again: a moment of the session, the beat that reads the record, a look at the files, a run's line. */
type Moved = { kind: 'moment'; m: ChatFollowed } | { kind: 'beat' } | { kind: 'files' } | { kind: 'runs' };

/**
 * What one follower of a chat holds between what moves: where the chat is, the stamp of its files, its tasks as it spans them, its files
 * as kept, the sources listed and folded since,
 * their projection last sent, the read mark, the runs waiting, the presence last sent, and the words of a read that failed, until one
 * works.
 */
type Held = {
  readonly e: Engine;
  readonly reads: ChatReads;
  place: ChatPlace;
  stamp: string;
  spans: TaskSpan[];
  files: Files;
  sources: ChatSources;
  events: ChatEvent[];
  mark: ReadMark | undefined;
  waiting: number;
  shown: string;
  unread: string | null;
};

/** The session the follow's events are of: the last one listed, until a read of the view says another. */
const followedOf = (h: Held) => h.sources.sessions.at(-1);

/** The task the chat numbers `attempt` in, and that attempt as its task numbers it; undefined where no task holds it. */
const ownerOf = (h: Held, attempt: number) => {
  const span = [...h.spans].reverse().find((s) => s.offset < attempt);
  return span === undefined ? undefined : { task: span.task, n: attempt - span.offset };
};

/** What the follower has not read of the session followed, read once it joins the follow: from its cursor, of its own attempt. */
const caughtOf = (h: Held, task: string) => {
  const at = followedOf(h);
  const owner = at === undefined ? undefined : ownerOf(h, at.attempt);
  if (at?.cursor === undefined || owner?.task !== task) return Effect.succeed(undefined) satisfies Effect.Effect<ChatFollowed | undefined>;
  return asked('transcript', h.e.transcript(task, at.cursor, { attempt: owner.n })).pipe(
    Effect.map((read) => ({ kind: 'events', events: read.events, cursor: read.cursor }) satisfies ChatFollowed),
    Effect.orElseSucceed(() => undefined),
  ) satisfies Effect.Effect<ChatFollowed | undefined>;
};

/** The files `h` holds numbered again across its tasks, into its sources. */
const respanned = (h: Held) => {
  h.sources = joined(h.sources, h.spans, h.files);
};

/**
 * The current task's view read again into `h`: its phase and saids, and each attempt it names that is not held, read whole; a task filed
 * since it was listed spanned after the others.
 */
const viewed = (h: Held) =>
  Effect.gen(function* () {
    const task = h.place.tasks.at(-1);
    if (task === undefined) return;
    const view = yield* asked('view', h.e.view(task));
    if (!view.state.filedAt) return;
    const known = h.spans.at(-1)?.task === task ? h.spans.at(-1) : undefined;
    const offset = known?.offset ?? offsetAfter(h.spans.at(-1));
    const held = new Set(h.sources.sessions.map((s) => s.attempt));
    const fresh = yield* Effect.forEach(
      view.state.attempts.filter((a) => !held.has(offset + a.n)),
      (a) => sessionOf(task, a, offset),
    );
    const span: TaskSpan = { task, offset, attempts: view.state.attempts.map((a) => a.n), said: view.state.said };
    h.spans = known === undefined ? [...h.spans, span] : [...h.spans.slice(0, -1), span];
    h.sources = { ...h.sources, sessions: [...h.sources.sessions, ...fresh], phase: view.phase };
    respanned(h);
  });

/** The last session's transcript read into `h` from its cursor. */
const lastRead = (h: Held) =>
  Effect.gen(function* () {
    const at = followedOf(h);
    const owner = at === undefined ? undefined : ownerOf(h, at.attempt);
    if (owner === undefined || at?.cursor === undefined) return;
    const read = yield* asked(
      'transcript',
      h.e
        .transcript(owner.task, at.cursor, { attempt: owner.n })
        .pipe(Effect.catchTag('TranscriptRefused', () => Effect.succeed(undefined))),
    );
    if (read) h.sources = withEvents(h.sources, at.attempt, read.events, read.cursor);
  });

/** The chat's files and the read mark read again into `h`. */
const filesRead = (h: Held) =>
  Effect.gen(function* () {
    h.files = yield* filesOf(h.place);
    respanned(h);
    h.mark = yield* tried(() => readReadMark(h.place.dir));
  });

/**
 * A look at the chat's files: its tasks listed again whole where `placeOf` names others, else the files and the view read where they
 * moved, or while a read fails; whether a message wakes its agent taken as `placeOf` says it.
 */
const looked = (h: Held, placeOf: () => ChatPlace) =>
  Effect.gen(function* () {
    const now = placeOf();
    const moved = now.tasks.join('\n') !== h.place.tasks.join('\n');
    h.place = now;
    if (moved) {
      h.stamp = filesStamp(now);
      const read = yield* listed(now);
      [h.sources, h.spans, h.files] = [read.sources, read.spans, read.files];
      h.mark = yield* tried(() => readReadMark(now.dir));
      return;
    }
    const stamp = filesStamp(h.place);
    if (stamp === h.stamp && h.unread === null) return;
    h.stamp = stamp;
    yield* Effect.all([filesRead(h), viewed(h)], { discard: true });
  });

/** What `moved` asks read, folded into what `h` holds. */
const folded = (h: Held, placeOf: () => ChatPlace, moved: Moved) =>
  Effect.gen(function* () {
    if (moved.kind === 'runs') h.waiting = yield* waitingNow(h.reads);
    else if (moved.kind === 'beat') yield* Effect.all([viewed(h), lastRead(h), filesRead(h)], { discard: true });
    else if (moved.kind === 'files') yield* looked(h, placeOf);
    else if (moved.m.kind === 'events') {
      const at = followedOf(h);
      if (at) h.sources = withEvents(h.sources, at.attempt, moved.m.events, moved.m.cursor);
    } else if (moved.m.kind === 'state' || moved.m.kind === 'moved' || moved.m.kind === 'settled') yield* viewed(h);
  });

/** What a fold changed in `h`, as the follower is sent it: the events new or changed and the presence where it moved, or nothing. */
const changesOf = (h: Held) => {
  const now = projectChat(h.sources);
  const changed = changedSince(h.events, now);
  h.events = now;
  const presence = presenceOf(h.sources.phase ?? undefined, h.waiting, now, h.mark, h.place.wakes, h.place.whyNot);
  const shown = JSON.stringify(presence);
  if (!changed.length && shown === h.shown) return [] satisfies ChatSent[];
  h.shown = shown;
  return [{ kind: 'changes', changes: { events: changed, cursor: chatCursor(cursorOf(h.sources)), presence } }] satisfies ChatSent[];
};

/**
 * What a fold of `moved` that ended `exit` sends: `unreadable` where it failed, once for each new reason; else `readable` first where a
 * read had failed before (a look, a beat or a run's line read it again), then what changed.
 */
const sentAfter = (h: Held, moved: Moved, exit: Exit.Exit<void, unknown>) => {
  if (Exit.isFailure(exit)) {
    const error = wordsOfCause(exit.cause);
    if (error === h.unread) return [] satisfies ChatSent[];
    h.unread = error;
    return [{ kind: 'unreadable', error }] satisfies ChatSent[];
  }
  const back: ChatSent[] = h.unread !== null && moved.kind !== 'moment' ? [{ kind: 'readable' }] : [];
  if (back.length) h.unread = null;
  return [...back, ...changesOf(h)] satisfies ChatSent[];
};

/** The follow of the task `h` holds, then a beat that reads the record and the follow asked for again, for as long as it is read. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const following = (h: Held, follow: ChatFollow, beatMs: number): Stream.Stream<Moved> =>
  Stream.suspend(() => {
    const task = h.spans.at(-1)?.task;
    const moments =
      task === undefined ? Stream.empty : follow(task, caughtOf(h, task)).pipe(Stream.map((m) => ({ kind: 'moment', m }) satisfies Moved));
    const beat = Stream.fromEffect(Effect.sleep(Duration.millis(beatMs))).pipe(Stream.map(() => ({ kind: 'beat' }) satisfies Moved));
    return moments.pipe(Stream.concat(beat), Stream.concat(following(h, follow, beatMs)));
  });

/**
 * The chat at `placeOf()` followed from the cursor `after`, or from nothing: `first`, what a reader there has not seen as the chat is now,
 * read once from the whole record (refused `Invalid`, before anything is followed, for a cursor no read gave); then `rest`, each change as
 * it happens, never one a reader was already sent.
 *
 * `rest` holds the sources it listed and folds into them only what moved: each moment of the task's session from `follow` (its events by
 * id into the session followed; its view read again on a state, a move or its end, which brings a new attempt, read whole, the words
 * said to it and its phase), the chat's files read again when the folder's sizes or times move (looked at every `filesMs`), and the runs
 * that wait on the person counted again when a run's line reaches the feed. Where the follow is refused or ends, it reads the record
 * every `beatMs` — the view, the last session's transcript from its cursor, the files — and asks for the follow again. A task other
 * than the one listed (`placeOf` read on each look at the files) is listed again whole. A read that fails is sent as `unreadable` and
 * read again on the next look until it works, then `readable`; `rest` itself never fails.
 */
export const followChat = Effect.fn('followChat')(function* (
  placeOf: () => ChatPlace,
  after: string | undefined,
  reads: ChatReads,
  follow: ChatFollow,
  { filesMs = FILES_CHECK_MS, beatMs = RECORD_BEAT_MS }: { readonly filesMs?: number; readonly beatMs?: number } = {},
) {
  const e = yield* EngineService;
  const feedEnd = yield* (yield* FeedDoor).lines.end();
  const place = placeOf();
  const stamp = filesStamp(place);
  const { sources, spans, files } = yield* listed(place);
  const events = projectChat(sources);
  const then = after === undefined ? [] : projectChat(yield* tried(() => sourcesAt(sources, readChatCursor(after), after)));
  const mark = yield* tried(() => readReadMark(place.dir));
  const waiting = yield* waitingNow(reads);
  const presence = presenceOf(sources.phase ?? undefined, waiting, events, mark, place.wakes, place.whyNot);
  const first: ChatChanges = { events: changedSince(then, events), cursor: chatCursor(cursorOf(sources)), presence };
  const h: Held = { e, reads, place, stamp, spans, files, sources, events, mark, waiting, shown: JSON.stringify(presence), unread: null };
  const looks = Stream.tick(Duration.millis(filesMs)).pipe(
    Stream.drop(1),
    Stream.map(() => ({ kind: 'files' }) satisfies Moved),
  );
  const runs = followFeed(feedEnd).pipe(
    Stream.filter((f) => f.kind === 'line' && isRunLine(f.line)),
    Stream.map(() => ({ kind: 'runs' }) satisfies Moved),
    Stream.catchCause(() => Stream.empty),
  );
  const rest = Stream.mergeAll([following(h, follow, beatMs), looks, runs], { concurrency: 'unbounded' }).pipe(
    Stream.mapEffect((moved) =>
      folded(h, placeOf, moved).pipe(
        Effect.exit,
        Effect.map((exit) => sentAfter(h, moved, exit)),
      ),
    ),
    Stream.flatMap((out) => Stream.fromIterable(out)),
  );
  return { first, rest };
});

/** The name the chat publishes to the store's writes (`writesPublished`) once a word or an answer of the person is written. */
export const CHAT_WRITTEN = '/chat/';

/** A new outbox entry's id: the time it was written in base 36 and six random hex digits. */
const entryId = () => `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;

/**
 * The `text` the `caller` wrote put in the outbox of the chat at `place`, which the keeper says to the task once it is up (`sayOutbox`),
 * in the words that say who wrote it (`framedFor`): the entry, carrying `from` where an agent wrote it. Who wrote it is the caller its
 * token says (`stepSpeaker`): the person under any token of theirs, the board's cookie included, as the person; an agent, by its session
 * or a standing token minted for it, under its agent's name. Refused (`Invalid`) for text that is empty or longer than `CHAT_TEXT_MAX`,
 * for words that say they are from an agent (`from`, retired: `fromRefusal`), and for an agent under a name no agent speaks under
 * (`speakerRefusal`).
 */
export const chatSay = Effect.fn('chatSay')(function* (place: ChatPlace, text: string, caller: ProposalCaller, from?: Speaker) {
  if (typeof text !== 'string' || text.trim() === '')
    return yield* Effect.fail(
      new Invalid({
        message: 'The message is empty: write something to send.',
        details: { causes: [{ reason: 'FieldValueRequired', field: 'text' }] },
      }),
    );
  if (text.length > CHAT_TEXT_MAX)
    return yield* Effect.fail(
      new Invalid({
        message: `The message is ${text.length} characters: send at most ${CHAT_TEXT_MAX}, in parts if it is longer.`,
        details: { causes: [{ reason: 'FieldValueInvalid', field: 'text' }] },
      }),
    );
  const speaker = stepSpeaker(caller);
  const fromRefused = fromRefusal(from);
  if (fromRefused !== null)
    return yield* Effect.fail(
      new Invalid({ message: fromRefused.message, details: { causes: [{ reason: 'FieldValueNotSupported', field: 'from' }] } }),
    );
  const speakerRefused = speakerRefusal(speaker);
  if (speakerRefused !== null)
    return yield* Effect.fail(
      new Invalid({ message: speakerRefused.message, details: { causes: [{ reason: 'FieldValueInvalid', field: 'caller' }] } }),
    );
  const at = new Date().toISOString();
  const entry: OutboxEntry = speaker.kind === 'agent' ? { id: entryId(), at, text, from: speaker } : { id: entryId(), at, text };
  yield* tried(() => appendOutbox(place.dir, entry));
  yield* writesPublished([CHAT_WRITTEN]);
  return entry;
});

/**
 * The person's answer to the ask `id` of the chat at `place` recorded, and the answer as its record keeps it: a file of their own, which
 * the keeper carries to her — back through the call she holds open, or said to her as words where no call of it is waiting any more
 * (`answersDue`). The keeper carries it, never this verb: an answer whose delivery depended on a live holder would be lost where the
 * holder is busy, and a restart owes exactly what the files say.
 *
 * Refused (`NotFound`) for an ask the chat does not hold, (`Conflict`) for one already answered, and (`Invalid`) as `answerFor` refuses
 * the picks — a question left out, a label that is no choice of it, blank words, several labels for a question that takes one.
 */
export const chatAnswer = Effect.fn('chatAnswer')(function* (place: ChatPlace, given: { id: string; picks: readonly AskPick[] }) {
  const asks = yield* tried(() => readAsks(place.dir));
  const ask = asks.find((one) => one.id === given.id);
  if (ask === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `${given.id} is no question of this chat: answer one its history gave.`,
        details: { causes: [{ reason: 'FieldValueNotFound', field: 'id' }] },
      }),
    );
  const answered = yield* tried(() => readAnswers(place.dir));
  const already = answered.find((one) => one.id === given.id);
  if (already !== undefined)
    return yield* Effect.fail(
      new Conflict({
        message: `${given.id} was answered at ${already.at}: read her chat again, which draws the answer.`,
        details: { causes: [{ reason: 'FieldValueDuplicate', field: 'id' }] },
      }),
    );
  const answers = yield* tried(() => answerFor(ask, given.picks));
  const answer: AskAnswer = { id: given.id, at: new Date().toISOString(), answers };
  yield* tried(() => appendAnswer(place.dir, answer));
  yield* writesPublished([CHAT_WRITTEN]);
  return answer;
});

/**
 * The turn the current task of the chat at `place` is answering stopped, and the stop as its record keeps it: the runtime ends the turn
 * through its harness and leaves the session open, and the stop is appended to the chat's own `stops.jsonl`, which the projection draws as
 * the keeper's quiet marker. The turn is ended before the line is written: a stop on the record is a turn the runtime stopped.
 *
 * Refused (`Conflict`) where no task is filed, and in the runtime's own words where it will not end the turn — she is not answering,
 * her session is not running, or her harness cannot end a turn without ending it.
 */
export const chatStop = Effect.fn('chatStop')(function* (place: ChatPlace) {
  const e = yield* EngineService;
  const task = place.tasks.at(-1);
  if (task === undefined)
    return yield* Effect.fail(
      new Conflict({
        message: 'No session of hers is filed, so there is no turn to stop.',
        details: { causes: [{ reason: 'NoSession', field: 'task' }] },
      }),
    );
  const ended = yield* e.interrupt(task).pipe(
    Effect.catchTags({
      InterruptRefused: (refused) =>
        Effect.fail(new Conflict({ message: refused.message, details: { causes: [{ reason: refused.reason, field: 'task' }] } })),
      InterruptUnsent: (unsent) =>
        Effect.fail(new Conflict({ message: unsent.message, details: { causes: [{ reason: 'Unsent', field: 'task' }] } })),
    }),
  );
  const stop: SourceStop = { at: ended.at, attempt: ended.attempt, task };
  yield* tried(() => appendStop(place.dir, stop));
  return stop;
});

/**
 * The person's read mark of the chat at `place` moved to the event `through`, and the mark: never back, so a mark behind the one
 * kept answers the one kept. Refused (`NotFound`) for an id the chat does not hold.
 */
export const chatRead = Effect.fn('chatRead')(function* (place: ChatPlace, through: string) {
  const events = projectChat(yield* sourcesOf(place));
  const at = events.findIndex((e) => e.id === through);
  if (at < 0)
    return yield* Effect.fail(
      new NotFound({
        message: `${through} is no event of this chat: mark one the history gave as read.`,
        details: { causes: [{ reason: 'FieldValueNotFound', field: 'through' }] },
      }),
    );
  const kept = yield* tried(() => readReadMark(place.dir));
  if (kept !== undefined && events.findIndex((e) => e.id === kept.through) >= at) return kept;
  const mark: ReadMark = { through, at: new Date().toISOString() };
  yield* tried(() => writeReadMark(place.dir, mark));
  return mark;
});
