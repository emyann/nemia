/**
 * The workflow layer's feed: one line for each change in what the tick judged of a run or of a step, one from each daemon once it has
 * taken the store (`startedLine`), one for each pause of the store put and lifted (`storeOnce`), and one for each change of a factory's
 * level in force (`levelLines`), of its conflicts pending or settled (`conflictLines`) and of the store's readiness (`readinessLines`),
 * appended to `$WF_ROOT/feed.jsonl`, and read by `nemia watch`.
 *
 * The engine keeps a feed of what happened to its tasks (`engine/feed.jsonl`: filed, started, ended, settled). What the workflow layer
 * decides on top of it — a step at its gate, one that signed off blocked, a loop out of rounds, a run waiting on another, a person's
 * approval — is a pass's judgement, gone with the pass. This is where it is written down, as it changes, so a watcher reads it here
 * rather than asking again.
 *
 * **A report, never an input.** The daemon is its one writer — its tick, and `up` once it holds the store — and nothing reads it to
 * decide: every pass judges from the world (`assess`), and a feed deleted by hand costs the history, not a decision.
 *
 * **What a pass compares against is the feed itself**, folded (`foldFeed`): not a copy of the last words kept in memory, which a
 * restarted daemon would not have, and not the run's record, which `nemia record` prints and the tick would then rewrite on every change. A
 * process keeps the fold it has read so far with the byte it read to (`FeedMemo`), so a pass reads only the lines written since —
 * its own and any other writer's — and a process with no fold reads the whole feed once. So a restart writes nothing for what did not
 * change, and a `nemia tick` typed beside `nemia up` is read by the daemon's next pass rather than said again. A run at rest whose words
 * stand writes nothing when only its notes are worded anew, so a new wording does not say again every run long finished.
 *
 * **The cursor is the engine's**: a byte offset of complete lines, 0 or one a read handed out, which the engine's feed may report
 * `expired` once the store has dropped the lines before it. A read stops at the last newline, so it never passes a line half written.
 * Unlike the engine's, a cursor that is not at the start
 * of a line, or is past the end, is refused by name (`feedCursorRefusal`): read on from there and every line after it would be misread.
 *
 * Pure: the line, the fold, what a pass owes and what it judged of a run in the feed's words (`feedWords`). The file — read, appended to
 * and followed — is `feed.store.ts`'s, and the verbs hand the rest of the package what it needs.
 */
import { onYouWords, shownStatus, type ListedPhase, type Listing } from '../list/list.ts';
import type { EnginePhase } from '../views/views-words.ts';
import { type AssigneeEnd, oneLine, type Run } from '../record/record.ts';
import type { Assessment } from '../tick/assess.ts';
import type { Closeout } from '../closeout/index.ts';
import { holdWord } from '../wait/wait.ts';
import { SLOT_WAIT } from '../cap/cap.ts';
import { runCodes, type AnswerVia, type WaitOn } from '../phase/phase.ts';
import { takeoverLine, type DaemonStanding } from '../daemon/daemon.ts';
import {
  DAEMON_STARTED,
  DENIED,
  isOnce,
  codesOf,
  messageOf,
  reasonOf,
  REMOVED,
  LINE_WORDS,
  sourceOf,
  typeOf,
  waitsOf,
  type InvolvedKind,
  type Reason,
  type LineSource,
  type LineType,
} from './reason.ts';
import { currentOf } from '../former-reason/former-reason.ts';
import type { FactoryLevel } from '../level/level.ts';
import type { Actor, EventRequest, EventWaits, Readiness } from 'objects';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import type { ConflictsDue } from '../../contracts/conflicts-said.contract.ts';
import type { AddsMissingDue } from '../../contracts/adds-missing-said.contract.ts';

export { DAEMON_STARTED, REMOVED, LINE_WORDS };
export type { InvolvedKind, Reason };

/** The version every line this `nemia` writes is stamped with; a line with none is upgraded on read (`upgraded`). */
export const FEED_VERSION = 'nemia/v1';

/**
 * What a signal is about: a run by its id, one of its steps (`<run>/<step>`), a daemon by its pid, the store (`STORE`), or a factory by
 * its name.
 */
export type Involved = { kind: InvolvedKind; name: string };

/**
 * The five closed labels a line carries, as a filing's do (`stepLabels`): the run, its factory and its workflow, and on a step's line the
 * step and its agent. A daemon's line is of no run and carries none.
 */
export type ClosedFeedLabels = { run?: string; factory?: string; workflow?: string; step?: string; agent?: string };

/**
 * The labels a line carries: the closed five (`ClosedFeedLabels`) and, on a run's line and its steps', the labels a person put on the
 * run when the line was written (`Run.labels`), whose keys are never one of the five (`RESERVED_LABEL_KEYS`).
 */
export type FeedLabels = ClosedFeedLabels & Readonly<Record<string, string>>;

/**
 * What a v1 line says besides the four fields it keeps for one release: its version, what it is about (`involved`), its labels, the
 * `reason` a machine selects on and what qualifies it (`on`, what a `Waiting` line waits on; `via`, where an `AwaitingAnswer` line's
 * answer is asked), how serious it is (`type`), whether it waits on a person (`waits`), who wrote it (`source`) and the
 * `message` a person reads. And, on a `ToolDenied` one-shot alone, the `call` the harness denied, as `denialText` spells it, and `try`,
 * the step's try it belongs to, from 1 — the two fields a selector matches a denial by, and the two the tick counts the denials already
 * written by.
 *
 * Every one is optional on the type, because a line read off a feed written by an older `nemia` has none: `upgraded` is the one door
 * that fills them in, and every reader downstream of it sees them all.
 */
type Line = {
  apiVersion?: typeof FEED_VERSION;
  involved?: Involved;
  labels?: FeedLabels;
  reason?: Reason;
  on?: WaitOn;
  via?: AnswerVia;
  type?: LineType;
  waits?: EventWaits;
  source?: LineSource;
  message?: string;
  call?: string;
  try?: number;
  request?: EventRequest;
};

/**
 * A run's line of the feed: when, which run, which step of it (none for the run's own line), the word the tick judged, and the note beside
 * it — and what a v1 line signs it with (`Line`). A line of a person's act — an approval, a call-off, a hold put — carries who acted
 * (`actor`, objects' `Actor`) where the record says, which is no part of what tells one occurrence from another (`onceKey`).
 */
export type RunLine = { at: string; run: string; step?: string; word: string; note?: string; actor?: Actor } & Line;

/** A daemon's line of the feed: when, its pid, that it started, and how the daemon before it ended. */
export type DaemonLine = { at: string; daemon: number; word: typeof DAEMON_STARTED; note?: string } & Line;

/**
 * The one name a line of the store carries (`involved {kind: 'Store', name: 'store'}`): the feed is one store's, so there is one store to
 * be about.
 */
export const STORE = 'store';

/**
 * The store's line of the feed: when, which store (`STORE`), the word — its pause put or lifted (`storeOnce`), a factory's level in
 * force (`levelLines`), its readiness (`readinessLines`), or the processes of a finished run the daemon's free sweep ended
 * (`leftEndedLine`) — and the note beside it: the moment the pause was put, the factory's level in words, each missing piece a run
 * waits on with its fix, or the run and each process ended. A put carries who put the pause (`by`), the person's words for why
 * (`why`) and the caller who put it (`actor`), each where the pause's file says it, never in the note, which pairs the put with its
 * lift. Of no run, so it carries no run's labels — a level's line carries its factory's alone (`labels.factory`), and a line of
 * processes ended the run's id alone (`labels.run`) — and a subscription scoped to a factory is handed it as it is handed a daemon's.
 */
export type StoreLine = { at: string; store: string; word: string; note?: string; by?: string; why?: string; actor?: Actor } & Line;

/**
 * A factory's line of the feed: when, which factory, the word — its upgrade's conflicts pending or settled (`conflictLines`) — and the
 * note beside it, the `ConflictsPending` condition's message. Of no run: it carries its factory's label alone (`labels.factory`).
 */
export type FactoryLine = { at: string; factory: string; word: string; note?: string } & Line;

/** One line of the feed: a run's (`RunLine`), a daemon's (`DaemonLine`), the store's (`StoreLine`) or a factory's (`FactoryLine`). */
export type FeedLine = RunLine | DaemonLine | StoreLine | FactoryLine;

/**
 * Whether `line` is a run's line, which the fold, a subscription's scope and the board's events read by its run.
 * @param line The feed's line to judge.
 */
export const isRunLine = (line: FeedLine): line is RunLine => 'run' in line;

/**
 * Whether `line` is the store's (`StoreLine`): its pause put or lifted, or a factory's level.
 * @param line The feed's line to judge.
 */
export const isStoreLine = (line: FeedLine): line is StoreLine => 'store' in line;

/**
 * Whether `line` is a factory's (`FactoryLine`): its upgrade's conflicts pending or settled.
 * @param line The feed's line to judge.
 */
export const isFactoryLine = (line: FeedLine): line is FactoryLine => 'factory' in line;

/**
 * What `line` is about, read off its `involved` where it has one and derived from its `run` and `step` where it has not, so a v0 line and
 * the v1 line of the same thing come to the same thing: a run by its id, a step as `<run>/<step>`, a daemon by its pid, the store and a
 * factory by their names. Pure.
 * @param line The feed's line, of any version.
 */
export const involvedOf = (line: FeedLine) =>
  line.involved ??
  (isRunLine(line)
    ? line.step === undefined
      ? { kind: 'Run', name: line.run }
      : { kind: 'Step', name: `${line.run}/${line.step}` }
    : isStoreLine(line)
      ? { kind: 'Store', name: line.store }
      : isFactoryLine(line)
        ? { kind: 'Factory', name: line.factory }
        : { kind: 'Daemon', name: String(line.daemon) });

/** The labels `line` carries, its own where it has them, else what a v0 line says: its run, and its step where it names one. */
const labelsOf = (line: FeedLine) =>
  line.labels ?? (isRunLine(line) ? { run: line.run, ...(line.step !== undefined ? { step: line.step } : {}) } : {});

/**
 * `line` as a v1 signal: a line already stamped `nemia/v1` as it is, and any other with its version, what it is about, its labels, its
 * reason, its type, whether it waits, its source and its message filled in from the word and the note it was written with. Pure, and
 * nothing on disk is rewritten — this is read, never written back.
 *
 * It is also the one stamp a new line gets: `feedChanges`, `startedLine` and `onceLines` build the fields a line is written with and
 * hand them here, so a line written and a line upgraded say the same reason, type, wait and message. A line's `source` is the reason's by
 * the table (`sourceOf`), unless the offer named one of its own: a hold the tick lifted is the tick's deed under a reason a person's verb
 * usually writes, and nothing but the pass that lifted it can know that.
 *
 * A line that carries an `apiVersion` is trusted as written, whatever version it names, but for its reason: a code the feed no longer
 * names (`FORMER_REASONS`) reads as its current one, with its `on` or `via`, and a step's `Waiting` with no `on` as `Pending`
 * (`currentOf`), its `waits` and its type kept as written. A `nemia` newer than this one may name a reason this table does not have, or
 * mark as waiting a reason this one does not: re-deriving either would answer for its writer, and a line is a report of what its writer
 * judged. Only a line with no version at all — one written before the feed was signed — is read off its word, and even then the fold
 * reaches what it needs through `involvedOf` and the table where a key is still missing. Its note is never read for a code.
 *
 * A line built with its `reason` keeps it: a run's and a step's word carry the code the listing judged them by (`feedWords`), and only
 * a line that carries none — a v0 line, a one-shot offered by its word — is classified off its word (`reasonOf`). The reason is placed
 * where a classified one would be, so a line written says its fields in one order whichever way its reason came.
 * @param line The line as written or as built, signed or not.
 */
export function upgraded(line: FeedLine) {
  if (line.apiVersion !== undefined) return current(line) satisfies FeedLine;
  const { reason: given, on: givenOn, via: givenVia, ...said } = line;
  const involved = involvedOf(line);
  const { reason, on, via } =
    given === undefined ? codesOf(line, involved.kind) : currentOf({ reason: given, on: givenOn, via: givenVia }, involved.kind);
  return {
    ...said,
    apiVersion: FEED_VERSION,
    involved,
    labels: labelsOf(line),
    reason,
    ...(on ? { on } : {}),
    ...(via ? { via } : {}),
    type: typeOf(reason),
    ...(waitsOf(reason) ? { waits: 'person' as const } : {}),
    source: line.source ?? sourceOf(reason),
    message: lineMessage(line),
  } satisfies FeedLine;
}

/**
 * The message a person reads of `line`: its word and its note (`messageOf`) — but for the store's line that says who paused it and why,
 * which reads `store paused by ann · merging by hand`, or `store paused by ann` where no why was given. Pure.
 */
const lineMessage = (line: FeedLine) => {
  if (!isStoreLine(line) || (!line.by && !line.why)) return messageOf(line);
  return `${line.word}${line.by ? ` by ${line.by}` : ''}${line.why ? ` · ${line.why}` : ''}`;
};

/**
 * A signed line with its reason current (`currentOf`): the line as it is where its code is, else the same line under the current code
 * and its qualifier, in the place the reason was. Its other fields — `waits`, `type`, `message` — are its writer's, kept. Pure.
 */
function current(line: FeedLine) {
  if (line.reason === undefined) return line;
  const kind = involvedOf(line).kind;
  const now = currentOf({ reason: line.reason, on: line.on, via: line.via }, kind);
  if (now.reason === line.reason && now.on === line.on && now.via === line.via) return line;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(line)) {
    if (key === 'on' || key === 'via') continue;
    if (key !== 'reason') out[key] = value;
    else Object.assign(out, { reason: now.reason }, now.on ? { on: now.on } : {}, now.via ? { via: now.via } : {});
  }
  return out as FeedLine;
}

/**
 * A line as a store decoded it off disk, upgraded to a v1 signal (`upgraded`): the one door between the loose shape the JSON held — a
 * string where this version writes a literal, so a line a newer `nemia` wrote is never dropped — and the typed line every reader works
 * with. The schemas that decode a line (`FeedLineSchema`, and the digest the deliverer keeps) read through here and nowhere else. A wait on
 * the base branch's checkout, which a line written before the word was renamed says `on: 'checkout'`, reads as `base` (`WAIT_ON`).
 * @param line The line's keys as the store's schema decoded them.
 */
export const lineAsRead = (line: Readonly<Record<string, unknown>>) =>
  upgraded((line.on === 'checkout' ? { ...line, on: 'base' } : line) as unknown as FeedLine) satisfies FeedLine;

/**
 * The line a daemon of pid `pid` writes once it has taken the store, at `at`, saying how the holder it `replaced` ended: stopped (when),
 * gone without a stop (`takeoverLine`'s words, `now` the clock they measure by), or none before it. Pure.
 * @param pid The process id of the daemon that took the store.
 * @param replaced How the holder before it ended: stopped, gone without a stop, or none.
 * @param at When the daemon took the store, an ISO time.
 * @param now The clock the words of a holder gone without a stop measure by, in ms since the epoch.
 */
export function startedLine(pid: number, replaced: DaemonStanding, at: string, now: number) {
  const gone = takeoverLine(replaced, 'the store', now);
  const note =
    replaced.kind === 'none'
      ? 'first daemon on this store'
      : replaced.kind === 'stopped'
        ? `last stopped at ${replaced.file.stoppedAt}`
        : gone && `last gone without a stop: ${gone}`;
  return upgraded({
    at,
    daemon: pid,
    word: DAEMON_STARTED,
    ...(note ? { note } : {}),
    involved: { kind: 'Daemon', name: String(pid) },
    labels: {},
  }) as DaemonLine;
}

/**
 * The line the daemon's free sweep writes once it has ended the processes a finished run `run` left running, at `at`, `note` naming the
 * run and each process (`leftLineNote`): the store's, labelled with the run alone, so a subscription scoped to that run is handed it.
 * Built from its own fields. Pure.
 * @param run The id of the finished run whose processes were ended.
 * @param note The words naming the run and each process ended.
 * @param at When the sweep ended them, an ISO time.
 */
export const leftEndedLine = (run: string, note: string, at: string) =>
  upgraded({
    at,
    store: STORE,
    word: LINE_WORDS.LeftEnded,
    note,
    involved: { kind: 'Store', name: STORE },
    labels: { run },
    reason: 'LeftEnded',
  }) as StoreLine;

/**
 * The line the daemon's keeper writes once, where its beats begin to fail, at `at`: the store's, `note` the refusal's words. Built from its
 * own fields. Pure.
 * @param note The words of the refusal that failed the beat.
 * @param at When the first failed beat ended, an ISO time.
 */
export const unkeptLine = (note: string, at: string) =>
  upgraded({
    at,
    store: STORE,
    word: LINE_WORDS.NemiaUnkept,
    note,
    involved: { kind: 'Store', name: STORE },
    labels: {},
    reason: 'NemiaUnkept',
  }) as StoreLine;

/**
 * What the feed has said last of each thing it has not said is removed (`said`, keyed by what the line is about), and how many one-shots
 * it holds of each step's try (`shots`): a one-shot is counted and never becomes a step's last word, or the next pass would say the
 * step's real word again.
 */
export type FeedFold = { said: Map<string, FeedSaid>; shots: Map<string, number> };

/** A fold of nothing. */
export const freshFold = () => ({ said: new Map(), shots: new Map() }) satisfies FeedFold;

/**
 * A process's fold of the feed, as far as it has read it: the byte it read to (`cursor`), and the generation of the feed it read
 * (`generation`, the Feed door's end: the file's inode), so a feed replaced or truncated under it is read again from the start instead of
 * compared against a fold of another file.
 */
export type FeedMemo = { cursor: number; generation?: number; fold: FeedFold };

/** A fold of nothing: what a process that has read no feed starts from. */
export const freshMemo = () => ({ cursor: 0, fold: freshFold() }) satisfies FeedMemo as FeedMemo;

/** Where the fold keeps what a line is about, derived the same from a v0 line and a v1 one. */
const foldKey = (involved: Involved) => `${involved.kind}/${involved.name}`;

/**
 * Where the fold keeps the level last said of the factory `factory`: no `Run/` key, so a run's `removed` neither reads nor forgets it, and
 * no `Step/` one, so no run's `forget` does.
 */
const levelKey = (factory: string) => `Level/${factory}`;

/**
 * Where the fold keeps the conflicts last said of the factory `factory`: no `Run/` or `Step/` key, as `levelKey`, so no `removed` forgets
 * it.
 */
const conflictsKey = (factory: string) => `Conflicts/${factory}`;

/** Where the fold keeps what was last said of the factory `factory`'s library adds: no `Run/` or `Step/` key, as `conflictsKey`. */
const addsKey = (factory: string) => `Adds/${factory}`;

/** Where the fold keeps what was last said of the card `card` of the factory `factory` clashing: no `Run/` or `Step/` key, as `addsKey`. */
const clashKey = (factory: string, card: string) => `Clash/${factory}/${card}`;

/** The key the fold keeps the last word said of a card's stalled wait under: per factory and card, never a run's. */
const waitKey = (factory: string, card: string) => `Wait/${factory}/${card}`;

/** Where the fold keeps the store's readiness last said: no `Run/` or `Step/` key, as `levelKey`, so no `removed` forgets it. */
const READINESS_KEY = 'Readiness/store';

/** Where the fold keeps the word last said of her session's definition, a key of its own as `READINESS_KEY` is. */
const NEMIA_KEY = 'Nemia/session';
/**
 * Where the fold counts one occurrence of a one-shot: the reason its word names, what the line is about (`foldKey`'s shape, so `forget`
 * reads the run off it), the try it belongs to, and the note that tells one occurrence from another — the note last, so `holdOnce` reads
 * it back off the key. A run id and a step name are slugs and carry no `#`, so the note is what follows the second one.
 */
const onceKey = (involved: Involved, reason: Reason, tried: number | undefined, note: string | undefined) =>
  `${reason} ${involved.kind}/${involved.name}#${tried ?? 0}#${note ?? ''}`;

/** What a one-shot of `run`, of its step `step` where it is of one, is about: the same `Involved` a line of it carries. */
const onceInvolved = (run: string, step: string | undefined) =>
  (step === undefined ? { kind: 'Run', name: run } : { kind: 'Step', name: `${run}/${step}` }) satisfies Involved;

/** What a one-shot's key says the line is about, as `onceKey` joined it after the reason. */
const onceAbout = (key: string) => key.slice(key.indexOf(' ') + 1);

/** The reason `line` names, its own where it has one, else the word's by the table. */
const reasonOfLine = (line: FeedLine, involved: Involved) => (line.reason ?? reasonOf(line, involved.kind)) satisfies Reason;

/** A run and every step and one-shot of it taken out of the fold: what a `removed` line says the store no longer has. */
function forget(fold: FeedFold, run: string) {
  fold.said.delete(foldKey({ kind: 'Run', name: run }));
  for (const key of fold.said.keys()) if (key.startsWith(`Step/${run}/`)) fold.said.delete(key);
  for (const key of fold.shots.keys())
    if (onceAbout(key).startsWith(`Run/${run}#`) || onceAbout(key).startsWith(`Step/${run}/`)) fold.shots.delete(key);
}

/** Counts one occurrence of the one-shot `line` says, under its key (`onceKey`). */
const counted = (fold: FeedFold, line: FeedLine, involved: Involved, reason: Reason) => {
  const key = onceKey(involved, reason, line.try, line.note);
  fold.shots.set(key, (fold.shots.get(key) ?? 0) + 1);
};

/**
 * Each run's line folded onto what came before, keyed by what it is about (`involvedOf`), so a feed of v0 lines and one of v1 lines fold
 * to the same state: the last word said of each run and step wins, a `removed` forgets a run and everything of it, and a one-shot goes to
 * its own count and never to a step's last word. The store's one-shots are counted as a run's are (`storeOnce` reads them back), and a
 * `removed` leaves them, being of no run; a factory's level line is the last word said of that factory (`levelKey`, `levelLines` reads it
 * back), and a readiness line the last said of the store's readiness (`READINESS_KEY`, `readinessLines` reads it back); any other
 * store line — a code a newer `nemia` names — is no word the fold keeps. A factory's conflicts line is the last word said of its conflicts
 * (`conflictsKey`, `conflictLines` reads it back), and any other factory line is passed. A daemon's line is no run's. Pure.
 * @param fold The fold to move, changed in place and answered.
 * @param lines The feed's lines to fold on, in the order they were written.
 */
export function foldFeed(fold: FeedFold, lines: readonly FeedLine[]) {
  for (const l of lines) {
    if (isStoreLine(l)) {
      foldStore(fold, l);
      continue;
    }
    if (isFactoryLine(l)) {
      foldFactory(fold, l);
      continue;
    }
    if (!isRunLine(l)) continue;
    const involved = involvedOf(l);
    const reason = reasonOfLine(l, involved);
    if (isOnce(reason)) {
      counted(fold, l, involved, reason);
      continue;
    }
    if (reason === 'Removed' && involved.kind === 'Run') {
      forget(fold, involved.name);
      continue;
    }
    fold.said.set(foldKey(involved), saidOf(l));
  }
  return fold;
}

/**
 * The store's line `l` folded: a one-shot counted, a factory's level and the store's readiness each kept as the last word said of it,
 * any other passed — the processes a finished run left running that the free sweep ended (`LeftEnded`) and the keeper's beats that
 * began to fail (`NemiaUnkept`) among them, deeds with no
 * word to stand, so it moves no pause, level or readiness.
 */
function foldStore(fold: FeedFold, l: StoreLine) {
  const involved = involvedOf(l);
  const reason = reasonOfLine(l, involved);
  if (isOnce(reason)) counted(fold, l, involved, reason);
  const factory = l.labels?.factory;
  if (reason === 'LevelChanged' && factory !== undefined) fold.said.set(levelKey(factory), saidOf(l));
  if (reason === 'NotReady' || reason === 'Ready') fold.said.set(READINESS_KEY, { ...saidOf(l), reason });
  if (reason === 'NemiaOutdated' || reason === 'NemiaCurrent') fold.said.set(NEMIA_KEY, { ...saidOf(l), reason });
}

/**
 * A factory's line `l` folded: its conflicts pending or settled, its library adds missing or resolved, and a card of it clashing or
 * settled, or its wait stalled or freed (by the card its labels name), each kept as the last word said of them, with its reason; any
 * other passed.
 */
function foldFactory(fold: FeedFold, l: FactoryLine) {
  const reason = reasonOfLine(l, involvedOf(l));
  if (reason === 'ConflictsPending' || reason === 'ConflictsSettled') fold.said.set(conflictsKey(l.factory), { ...saidOf(l), reason });
  if (reason === 'AddsMissing' || reason === 'AddsResolved') fold.said.set(addsKey(l.factory), { ...saidOf(l), reason });
  const card = l.labels?.card;
  if ((reason === 'TriggersClash' || reason === 'ClashSettled') && card !== undefined)
    fold.said.set(clashKey(l.factory, card), { ...saidOf(l), reason });
  if ((reason === 'CardWaitStalled' || reason === 'CardWaitFreed') && card !== undefined)
    fold.said.set(waitKey(l.factory, card), { ...saidOf(l), reason });
}

/** The word and the note `line` says, as the fold keeps them. */
const saidOf = (line: FeedLine) => ({ word: line.word, ...(line.note !== undefined ? { note: line.note } : {}) });

/**
 * Whether the feed owes no line for `b`, having said `a` of it last: the same word and the same note — or, of a run at rest, the same word,
 * whatever the note, since a note moving on a run nothing moves is a change of wording.
 */
const same = (a: FeedSaid | undefined, b: FeedSaid, atRest: boolean) =>
  a !== undefined && a.word === b.word && (atRest || a.note === b.note);

/** The word and the note of a said, as a line carries them. */
const saidKeys = (said: FeedSaid) => ({
  word: said.word,
  ...(said.note !== undefined ? { note: said.note } : {}),
});

/**
 * A one-shot the pass offers the feed: a fact written exactly once per occurrence rather than a word that stands until it changes — a call
 * a harness denied, a person's act, a spawn refused, a session lost. The word and the note it says, the step it is of where it is of one,
 * the `call` a denial names and the `try` it belongs to where it has them, and a `source` over the reason's own where the deed is not the
 * one the reason implies (`upgraded`).
 *
 * **The reason is the word's, through the one classifier** (`reasonOf`): an offer carries no reason of its own, so the key an offer is
 * counted under and the key the line read back is counted under cannot drift apart and write the fact on every pass.
 *
 * What identifies one occurrence is its reason, what it is of, its try and its note (`onceKey`) — and, where several share all four, its
 * place among them: nothing in the runtime's journal stamps a denial, and two attempts of one try lost are told apart only by being two.
 * Who acted (`actor`) rides on the line and is no part of that identity: the same act read with and without its actor is one occurrence.
 */
export type Once = {
  step?: string;
  word: string;
  note?: string;
  call?: string;
  try?: number;
  source?: LineSource;
  by?: string;
  why?: string;
  actor?: Actor;
  request?: EventRequest;
};

/** What a one-shot offered is about: the run it is of, or its step, as `onceInvolved` says it — or the store, for `storeOnce`'s. */
type About = (o: Once) => Involved;

/**
 * The one-shots of `offers` the feed does not hold already, in the order they were offered. Pure.
 *
 * **The count is read off the feed, not remembered.** The fold counts the lines written under each occurrence's key (`shots`), and this
 * takes the rest. Two offers that come to one key are two occurrences, counted by their place among them, so a second denial of the same
 * call in the same try, or a second attempt of it lost, gets its own line and a repeat of the first gets none. So a pass writes a fact
 * once however many passes read it, and a restarted daemon, which reads the whole feed, writes it neither again nor never.
 *
 * **One occurrence is offered once.** Nothing here can tell two offers of one occurrence from two occurrences — that is what counting by
 * place means — so whoever offers is what keeps them apart: `holdOnce` leaves the absence rule silent about the hold the pass itself
 * lifted, rather than offering the same lift twice and trusting this to notice.
 */
function oncePast(fold: FeedFold, about: About, offers: readonly Once[]) {
  const walked = new Map<string, number>();
  const out: Once[] = [];
  for (const o of offers) {
    const involved = about(o);
    const key = onceKey(involved, reasonOf(o, involved.kind), o.try, o.note);
    const nth = walked.get(key) ?? 0;
    walked.set(key, nth + 1);
    if (nth < (fold.shots.get(key) ?? 0)) continue;
    out.push(o);
  }
  return out;
}

/** The note a hold's put and its lift both carry: the moment the hold was put, which is what tells one hold of a run from the next. */
const holdSince = (at: string) => `since ${at}`;

/**
 * Who lifted the hold or pause a lift's note is of (`note`), where the lift left that (`receipt`, paired by the moment of what it lifted):
 * nobody elsewhere. Pure.
 */
const liftedBy = (note: string, receipt: { since: string; actor: Actor } | undefined) =>
  receipt && note === holdSince(receipt.since) ? { actor: receipt.actor } : {};

/**
 * The one-shots a run's hold owes the feed: the put, for the hold the pass read on the record (`held`, its `at`) or lifted itself
 * (`lifted`), and the lift — the pass's own, and one for each put the feed holds that is no longer the hold on the record. A put or a
 * lift already written is no concern of this: each is an offer like any other, and `oncePast` holds it to one line. Pure.
 *
 * **The put is offered from the hold the pass lifted too.** `liftHold` takes the hold off the record before the pass is worded, so a pass
 * that reads a hold and lifts it in one go — a parent that succeeded before the daemon's next pass, or a daemon restarted after it — sees
 * only `lifted`. Offering the put from `held ?? lifted` is what keeps the person's own `nemia hold` from losing its line there; on a pass
 * that had already written the put, `oncePast` drops the second offer.
 *
 * **A fact a person deleted is answered by the pair, not by a key.** `nemia hold <run> --off` takes the hold's file away, so the next pass
 * reads only its absence; the feed holds the put, so the lift is due, and once written the pair is matched and no pass says it again. A
 * hold put, lifted and put again is two puts and two lifts, each told apart by the moment its hold was put (`holdSince`).
 *
 * The tick lifts a hold itself once every run it names has succeeded or been released (`liftHold`), and by then the hold is already off
 * the record, so the
 * absence rule would read the tick's own deed as a person's. The pass that lifted it says so (`lifted`), and that one put is the
 * absence rule's exception: exactly one lift either way, sourced by whoever took the hold off.
 *
 * The put carries who put the hold (`holder`, the record's hold's actor) where the record says; a lift read off an absence carries who
 * lifted it where the lift left that beside the run (`unheld`, paired by the moment of the hold it lifted), and names none elsewhere.
 */
function holdOnce(
  fold: FeedFold,
  run: string,
  held: string | undefined,
  lifted: string | undefined,
  holder: Actor | undefined,
  unheld: { since: string; actor: Actor } | undefined,
) {
  const involved = onceInvolved(run, undefined);
  const standing = held === undefined ? undefined : holdSince(held);
  const lifting = lifted === undefined ? undefined : holdSince(lifted);
  const since = standing ?? lifting;
  const out: Once[] = [
    ...(since !== undefined ? [{ word: LINE_WORDS.HoldPut, note: since, ...(holder ? { actor: holder } : {}) }] : []),
    ...(lifting !== undefined ? [{ word: LINE_WORDS.HoldLifted, note: lifting, source: 'tick' as const }] : []),
  ];
  const puts = onceKey(involved, 'HoldPut', undefined, '');
  for (const key of fold.shots.keys()) {
    if (!key.startsWith(puts)) continue;
    const note = key.slice(puts.length);
    if (note === standing || note === lifting) continue;
    out.push({ word: LINE_WORDS.HoldLifted, note, ...liftedBy(note, unheld) });
  }
  return out;
}

/**
 * The one-shots a run's assignee owes the feed: the put, while one stands on the record (`assignee`, its `at`, with the caller who put it),
 * and an end for each put the feed holds that is no longer the one on the record and has no end written yet — `lapsed` or `ended` with
 * the run, the tick's, where the receipt beside the run says so for that put (`unassigned`, paired by its `since`), and given back
 * otherwise, carrying who gave it back where the receipt says. Read off an absence, as a hold's lift is (`holdOnce`), so a restarted
 * daemon writes an end neither again nor never. Pure.
 */
function assigneeOnce(
  fold: FeedFold,
  run: string,
  assignee: { at: string; actor?: Actor } | undefined,
  unassigned: { since: string; how: AssigneeEnd; actor?: Actor } | undefined,
) {
  const involved = onceInvolved(run, undefined);
  const standing = assignee === undefined ? undefined : holdSince(assignee.at);
  const out: Once[] =
    assignee && standing !== undefined
      ? [{ word: LINE_WORDS.AssigneePut, note: standing, ...(assignee.actor ? { actor: assignee.actor } : {}) }]
      : [];
  const puts = onceKey(involved, 'AssigneePut', undefined, '');
  const ended = (note: string) =>
    (['AssigneeGivenBack', 'AssigneeLapsed'] as const).some((reason) => fold.shots.has(onceKey(involved, reason, undefined, note)));
  for (const key of fold.shots.keys()) {
    if (!key.startsWith(puts)) continue;
    const note = key.slice(puts.length);
    if (note === standing || ended(note)) continue;
    out.push(assigneeEnd(note, unassigned && note === holdSince(unassigned.since) ? unassigned : undefined));
  }
  return out;
}

/**
 * The end of the assignee put at `note`: ran out or ended with the run, the tick's, where its receipt says so; given back otherwise,
 * carrying who gave it back where the receipt says. Pure.
 * @param note The moment the assignee was put, as its put's line notes it (`holdSince`).
 * @param receipt The receipt beside the run for that put, if it is that put's.
 */
function assigneeEnd(note: string, receipt: { how: AssigneeEnd; actor?: Actor } | undefined) {
  if (receipt?.how === 'lapsed') return { word: LINE_WORDS.AssigneeLapsed, note, source: 'tick' } satisfies Once;
  if (receipt?.how === 'ended') return { word: LINE_WORDS.AssigneeGivenBack, note, source: 'tick' } satisfies Once;
  return { word: LINE_WORDS.AssigneeGivenBack, note, ...(receipt?.actor ? { actor: receipt.actor } : {}) } satisfies Once;
}

/** What the store's one-shots are about: the store, by its one name. */
const STORE_INVOLVED: Involved = { kind: 'Store', name: STORE };

/** The moments a hold and an assignee are paired by, as a pass read them of a run (`FeedWords`). */
type Paired = Pick<FeedWords, 'held' | 'lifted' | 'holder' | 'unheld' | 'assignee' | 'unassigned'>;

/**
 * The paired moments `labelled` carries, each key that is said and none that is not. Pure.
 * @param labelled What the pass read of the run: its paired moments among the rest.
 */
const pairedOf = ({ held, lifted, holder, unheld, assignee, unassigned }: Paired) =>
  Object.fromEntries(
    Object.entries({ held, lifted, holder, unheld, assignee, unassigned }).filter(([, value]) => value !== undefined),
  ) as Paired;

/**
 * The store's pause as a pass read it (`readPause`): the moment it was put while one stands, and who put it and why where its file says,
 * `null` when none does. A caller that did not read it passes nothing, and the feed then offers nothing of the store — no absence read
 * where nobody looked.
 */
export type FeedPause = { at: string; by?: string; why?: string; actor?: Actor } | null;

/**
 * Who last lifted the store's pause by hand (`nemia resume`, the api's `DELETE /api/pause`), as its lift left it beside the pause's file
 * (`readResumed`): the moment of the pause lifted (`since`), which pairs it with that pause's lift, and the caller (`actor`). Undefined
 * where none was left, and the lift then names nobody.
 */
export type FeedResumed = { since: string; actor: Actor } | undefined;

/**
 * The one-shots the store's pause owes the feed: the put, while a pause stands, and a lift for each put the feed holds that is not the one
 * standing. Each is a person's deed — `nemia pause` or a take-over they typed puts the file, and `nemia resume` takes it away, or the
 * pass, of a take-over's pause whose command has gone (`liftLapsedPause`) — so neither names a source over the table's. A put or a lift
 * already written is no concern of this: `oncePast` holds each to one line. Pure.
 *
 * **The lift is read off an absence**, as a hold's is (`holdOnce`): `nemia resume` or the pass deletes the file, so the next pass reads
 * only that none stands; the feed holds the put, so the lift is due, and once written the pair is matched. A pause put, lifted and put
 * again is two puts and two lifts, told apart by the moment each was put (`holdSince`); `nemia pause --now` on a store already paused
 * keeps the standing moment, and so writes no second put. A pause put and lifted between two passes leaves no line: a pass reads what
 * stands.
 *
 * The put carries who put the pause and why, as fields of its own (`by`, `why`, and the caller who put it, `actor`), never in its note:
 * the note is what the lift is paired by. The lift, read off an absence, carries who lifted it where the lift left that beside the
 * pause's file (`resumed`, paired by the moment of the pause it lifted), and names nobody elsewhere.
 */
function storeOnce(fold: FeedFold, pause: FeedPause, resumed?: FeedResumed) {
  const standing = pause === null ? undefined : holdSince(pause.at);
  const out: Once[] =
    pause !== null && standing !== undefined
      ? [
          {
            word: LINE_WORDS.StorePaused,
            note: standing,
            ...(pause.by ? { by: pause.by } : {}),
            ...(pause.why ? { why: pause.why } : {}),
            ...(pause.actor ? { actor: pause.actor } : {}),
          },
        ]
      : [];
  const puts = onceKey(STORE_INVOLVED, 'StorePaused', undefined, '');
  for (const key of fold.shots.keys()) {
    if (!key.startsWith(puts)) continue;
    const note = key.slice(puts.length);
    if (note !== standing) out.push({ word: LINE_WORDS.StoreResumed, note, ...liftedBy(note, resumed) });
  }
  return out;
}

/** The store's lines a pass owes the feed (`storeOnce`), each written once per occurrence (`oncePast`), stamped through `upgraded`. */
const storeLines = (fold: FeedFold, at: string, pause: FeedPause, resumed?: FeedResumed) =>
  oncePast(fold, () => STORE_INVOLVED, storeOnce(fold, pause, resumed)).map(
    (o) =>
      upgraded({
        at,
        store: STORE,
        word: o.word,
        ...(o.note !== undefined ? { note: o.note } : {}),
        ...(o.by !== undefined ? { by: o.by } : {}),
        ...(o.why !== undefined ? { why: o.why } : {}),
        ...(o.actor !== undefined ? { actor: o.actor } : {}),
        involved: STORE_INVOLVED,
        labels: {},
      }) as StoreLine,
  );

/**
 * Each factory's level in force as a pass read it (`levelsNow`): the level, its default and the raise in force, a raise past its end read
 * as gone. A caller that did not read them passes nothing, and the feed then says nothing of any factory's level.
 */
export type FeedLevels = readonly FactoryLevel[];

/**
 * The level of `row` in a person's words, the note of its line: `acme is at auto until <its end>, then semi-auto` while a raise
 * stands, else `acme is at semi-auto`. It is what the fold compares, so a raise given a new end is a line of its own. Pure.
 */
const levelNote = (row: FactoryLevel) =>
  row.raise === null
    ? `${row.factory} is at ${row.level}`
    : `${row.factory} is at ${row.level} until ${row.raise.until}, then ${row.default}`;

/**
 * The lines a factory's level owes the feed: one for each factory whose level in force is not what the feed said of it last
 * (`levelKey`), and, for a factory the feed has said nothing of, one only where it is above `manual`. A standing word, not a one-shot: a
 * level set, raised, its raise ended by `--end` or by its end passing, and set back again are each a change of the word, which a count of
 * one-shots by their note could not tell from a second offer of the first. Read off the levels in force (`FeedLevels`), never off the
 * verb that wrote them, so a raise that ends by itself, which nothing writes, is said as a person's `--end` is; a restarted daemon, whose
 * fold is the whole feed, says none again. Each is a person's deed by the table: a raise's end is the stretch the person gave it. Pure.
 */
function levelLines(fold: FeedFold, at: string, levels: FeedLevels) {
  return levels.flatMap((row) => {
    const said = fold.said.get(levelKey(row.factory));
    const note = levelNote(row);
    if (said === undefined ? row.level === 'manual' : said.note === note) return [];
    return [
      upgraded({
        at,
        store: STORE,
        word: LINE_WORDS.LevelChanged,
        note,
        involved: STORE_INVOLVED,
        labels: { factory: row.factory },
      }) as StoreLine,
    ];
  });
}

/**
 * The store's readiness as the daemon last read it (`readinessOf`, swept beside the passes): the read's pieces, of which the feed says
 * those a run waits on that are missing. A caller that did not read it passes nothing, and the feed then says nothing of it.
 */
export type FeedReadiness = Pick<Readiness, 'pieces'>;

/** The read's pieces a run waits on that are missing: `missing`, of cost `run` (a piece that declares no cost is read as `run`). */
const waitedOn = (read: FeedReadiness) => read.pieces.filter((piece) => piece.state === 'missing' && (piece.cost ?? 'run') === 'run');

/**
 * What a `not ready` line says of the missing pieces a run waits on: each by its name, where it is of a factory that factory and its
 * workflow, and the command of its first fix, else its message where it offers none — `mise (nemia/quick): nemia doctor fix mise
 * --factory nemia --workflow quick; …`. Pure.
 */
const missingNote = (missing: Readiness['pieces']) =>
  missing
    .map((piece) => {
      const where = piece.factory === undefined ? '' : ` (${[piece.factory, piece.workflow].filter((w) => w !== undefined).join('/')})`;
      return `${piece.name}${where}: ${piece.fixes[0]?.command ?? piece.message}`;
    })
    .join('; ');

/** The note of a `ready` line. */
const READY_NOTE = 'every piece a run waits on is in place';

/**
 * The line the store's readiness owes the feed: `not ready`, its note each missing piece a run waits on and its fix (`missingNote`),
 * where one is missing and the feed did not last say so in those words; `ready` where none is and the feed last said `not ready`; else
 * none. A standing word, kept in the fold under a key of its own (`READINESS_KEY`), as a factory's level is: read off the feed's own
 * lines, never remembered, so a restarted daemon, whose fold is the whole feed, says it again exactly where the read moved, and a store
 * the feed never called not ready is never said ready. A second piece missing, or one of two put back, moves the note, and is said.
 * The tick's judgement of the daemon's read. Pure.
 */
function readinessLines(fold: FeedFold, at: string, read: FeedReadiness) {
  const said = fold.said.get(READINESS_KEY);
  const missing = waitedOn(read);
  const due: FeedSaid | undefined =
    missing.length > 0
      ? said?.reason === 'NotReady' && said.note === missingNote(missing)
        ? undefined
        : { word: LINE_WORDS.NotReady, note: missingNote(missing), reason: 'NotReady' }
      : said?.reason === 'NotReady'
        ? { word: LINE_WORDS.Ready, note: READY_NOTE, reason: 'Ready' }
        : undefined;
  if (due === undefined) return [];
  return [upgraded({ at, store: STORE, ...saidKeys(due), involved: STORE_INVOLVED, labels: {}, reason: due.reason }) as StoreLine];
}

/** Whether her open session runs an older definition than the one built into the store, as the daemon last read it (`outdatedOf`). */
export type FeedNemia = { outdated: boolean };

/**
 * The line her session's definition owes the feed: `definition behind` where it is outdated and the feed did not last say so,
 * `definition current` where it is not and the feed last said behind, else none. A standing word kept in the fold under `NEMIA_KEY`, as
 * the readiness is, so a restarted daemon says nothing twice and a session never called behind is never said current. Pure.
 * @param fold What the feed has said so far.
 * @param at When the pass writes, an ISO time.
 * @param read Whether her session runs an older definition, as the daemon read it.
 */
function nemiaLines(fold: FeedFold, at: string, read: FeedNemia) {
  const behind = fold.said.get(NEMIA_KEY)?.reason === 'NemiaOutdated';
  if (read.outdated === behind) return [];
  const due: FeedSaid = read.outdated
    ? { word: LINE_WORDS.NemiaOutdated, note: 'the keeper files her again once nothing waits on her', reason: 'NemiaOutdated' }
    : { word: LINE_WORDS.NemiaCurrent, note: 'her session runs the built-in definition', reason: 'NemiaCurrent' };
  return [upgraded({ at, store: STORE, ...saidKeys(due), involved: STORE_INVOLVED, labels: {}, reason: due.reason }) as StoreLine];
}

/**
 * Each templated factory's `ConflictsPending` condition as a pass read it (`conflictsNow`): whether it is `True`, and its message. A
 * factory with no such condition is left out; a caller that did not read them passes nothing, and the feed says nothing of any factory.
 */
export type FeedConflicts = readonly { factory: string; pending: boolean; message?: string }[];

/**
 * What a pass owes the feed of one factory's conflicts (`contracts/conflicts-said.contract.ts`): `ConflictsPending` where they are
 * pending and the feed did not last say so, `ConflictsSettled` where they are not and it did, else nothing. Pure.
 * @param said What the feed last said of the factory's conflicts, or undefined where it has said nothing of them.
 * @param pending Whether the factory's `ConflictsPending` condition is `True` now.
 * @public
 */
export const conflictsDue: ConflictsDue = (said, pending) =>
  pending ? (said === 'ConflictsPending' ? undefined : 'ConflictsPending') : said === 'ConflictsPending' ? 'ConflictsSettled' : undefined;

/**
 * The lines a factory's conflicts owe the feed: one for each factory whose condition turned since the feed last said it (`conflictsDue`,
 * reading the reason the fold keeps under `conflictsKey`). A standing word compared by its reason alone, never its note, so a choice made
 * for one of three conflicts, which rewords the message, writes no line; a restarted daemon, whose fold is the whole feed, says none
 * again. Pure.
 */
function conflictLines(fold: FeedFold, at: string, conflicts: FeedConflicts) {
  return conflicts.flatMap(({ factory, pending, message }) => {
    const said = fold.said.get(conflictsKey(factory))?.reason;
    const due = conflictsDue(said === 'ConflictsPending' || said === 'ConflictsSettled' ? said : undefined, pending);
    if (due === undefined) return [];
    return [
      upgraded({
        at,
        factory,
        word: LINE_WORDS[due],
        ...(message !== undefined && message !== '' ? { note: message } : {}),
        involved: { kind: 'Factory', name: factory },
        labels: { factory },
        reason: due,
      }) as FactoryLine,
    ];
  });
}

/**
 * Each recorded factory's library adds as a pass read them (`addsMissingNow`): whether one is `missing` — the library holds no item of its
 * kind and name — and what to do about it. A factory with no record of its adds is left out, its adds being what it runs; a caller that
 * did not read them passes nothing, and the feed says nothing of any factory's adds.
 */
export type FeedMissing = readonly { factory: string; missing: boolean; message?: string }[];

/**
 * What a pass owes the feed of one factory's library adds (`contracts/adds-missing-said.contract.ts`): `AddsMissing` where one is missing
 * and the feed did not last say so, `AddsResolved` where none is and it did, else nothing. Pure.
 * @param said What the feed last said of the factory's adds, or undefined where it has said nothing of them.
 * @param missing Whether an add of the factory's record is missing now.
 * @public
 */
export const addsMissingDue: AddsMissingDue = (said, missing) =>
  missing ? (said === 'AddsMissing' ? undefined : 'AddsMissing') : said === 'AddsMissing' ? 'AddsResolved' : undefined;

/**
 * The lines a factory's library adds owe the feed: one for each factory whose missing adds turned since the feed last said them
 * (`addsMissingDue`, reading the reason the fold keeps under `addsKey`), its note what to do. Compared by its reason alone, as
 * `conflictLines` compares, so a second add going missing beside the first writes no line. Pure.
 */
function addsLines(fold: FeedFold, at: string, adds: FeedMissing) {
  return adds.flatMap(({ factory, missing, message }) => {
    const said = fold.said.get(addsKey(factory))?.reason;
    const due = addsMissingDue(said === 'AddsMissing' || said === 'AddsResolved' ? said : undefined, missing);
    if (due === undefined) return [];
    return [
      upgraded({
        at,
        factory,
        word: LINE_WORDS[due],
        ...(message !== undefined && message !== '' ? { note: message } : {}),
        involved: { kind: 'Factory', name: factory },
        labels: { factory },
        reason: due,
      }) as FactoryLine,
    ];
  });
}

/**
 * Each card that the card triggers of its factory would send to two workflows, as a pass read the inbox (`clash`, `cardsListed`): its
 * factory, its name and the triggers that clash. A caller that did not read the inbox passes nothing, and the feed says nothing of any.
 */
export type FeedClashes = readonly { factory: string; card: string; by: readonly string[] }[];

/** A factory's line of the card `card`, its reason `reason` and its note `note`. */
const clashLine = (at: string, factory: string, card: string, reason: 'TriggersClash' | 'ClashSettled', note: string) =>
  upgraded({
    at,
    factory,
    word: LINE_WORDS[reason],
    note,
    involved: { kind: 'Factory', name: factory },
    labels: { factory, card },
    reason,
  }) as FactoryLine;

/**
 * The lines the cards' clashes owe the feed: `TriggersClash` for each card that clashes now and the feed did not last say so, its note the
 * card, the triggers and the fix; `ClashSettled` for each card the feed last said clashes that clashes no more, edited, unlabelled or
 * removed. Compared by the reason the fold keeps under `clashKey`, never its note, so a third trigger joining a clash writes no line, and a
 * restarted daemon, whose fold is the whole feed, says none again. Pure.
 */
function clashLines(fold: FeedFold, at: string, clashes: FeedClashes) {
  const now = new Set(clashes.map(({ factory, card }) => clashKey(factory, card)));
  const begun = clashes
    .filter(({ factory, card }) => fold.said.get(clashKey(factory, card))?.reason !== 'TriggersClash')
    .map(({ factory, card, by }) =>
      clashLine(
        at,
        factory,
        card,
        'TriggersClash',
        `card ${card} waits: triggers ${by.join(', ')} would send it to two workflows. Change a labelSelector (nemia apply -f trigger.yaml -n ${factory}), or the card's labels.`,
      ),
    );
  const ended = [...fold.said.entries()].flatMap(([key, said]) => {
    if (!key.startsWith('Clash/') || said.reason !== 'TriggersClash' || now.has(key)) return [];
    const [factory = '', ...rest] = key.slice('Clash/'.length).split('/');
    const card = rest.join('/');
    return [clashLine(at, factory, card, 'ClashSettled', `card ${card} clashes no more`)];
  });
  return [...begun, ...ended];
}

/**
 * Each card whose wait on the cards of its `after:` only a person can release, as a pass read the inbox (`waits`, `cardsListed`): its
 * factory, its name and what a person reads of each such wait, the fix among it. A caller that did not read the inbox passes nothing,
 * and the feed says nothing of any.
 */
export type FeedWaits = readonly { factory: string; card: string; waits: readonly string[] }[];

/**
 * The lines the cards' stalled waits owe the feed: `CardWaitStalled` for each card stalled now that the feed did not last say so, its note
 * the card and each wait with its fix; `CardWaitFreed` for each card the feed last said stalled that is stalled no more — the card it waits
 * on succeeded or came back in play, its `after:` edited, started, or removed. Compared by the reason the fold keeps under `waitKey`, never
 * its note, so a wait that moves along stalled writes no line, and a restarted daemon, whose fold is the whole feed, says none again. Pure.
 */
function waitLines(fold: FeedFold, at: string, waits: FeedWaits) {
  const now = new Set(waits.map(({ factory, card }) => waitKey(factory, card)));
  const line = (factory: string, card: string, reason: 'CardWaitStalled' | 'CardWaitFreed', note: string) =>
    upgraded({
      at,
      factory,
      word: LINE_WORDS[reason],
      note,
      involved: { kind: 'Factory', name: factory },
      labels: { factory, card },
      reason,
    }) as FactoryLine;
  const begun = waits
    .filter(({ factory, card }) => fold.said.get(waitKey(factory, card))?.reason !== 'CardWaitStalled')
    .map(({ factory, card, waits: said }) => line(factory, card, 'CardWaitStalled', `card ${card} ${said.join('; ')}`));
  const ended = [...fold.said.entries()].flatMap(([key, said]) => {
    if (!key.startsWith('Wait/') || said.reason !== 'CardWaitStalled' || now.has(key)) return [];
    const [factory = '', ...rest] = key.slice('Wait/'.length).split('/');
    const card = rest.join('/');
    return [line(factory, card, 'CardWaitFreed', `card ${card} waits on no card only a person can release`)];
  });
  return [...begun, ...ended];
}

/** One call a step's sessions were denied, as the one-shot the feed writes of it: the call in its word and as a field of its own. */
const denialOnce = (d: FeedDenial) => ({
  step: d.step,
  word: `${DENIED}${d.call}`,
  note: `try ${d.try}`,
  call: d.call,
  try: d.try,
});

/**
 * The one-shot a step's closeout read says: `closed out`, its note the try it is of. The note is all the line carries of it — the closeout
 * itself is in the log record `emitFeed` writes beside the line (`FeedCloseout`), never in the feed.
 */
const closeoutOnce = (c: FeedCloseout) => ({
  step: c.step,
  word: LINE_WORDS.ClosedOut,
  note: `try ${c.try}`,
  try: c.try,
});

/**
 * The lines a pass owes the feed for the one-shots `words` carries: each call its steps were denied, each act a person took on the run
 * (`acts`), its hold's put and lift (`holdOnce`), its assignee's put and end (`assigneeOnce`), each fault the runtime journalled (`faults`)
 * and each closeout its steps gave (`closeouts`) — each written once per occurrence (`oncePast`), stamped through the one door
 * (`upgraded`). Pure.
 */
function onceLines(fold: FeedFold, at: string, run: string, words: FeedWords) {
  const runLabels = words.labels ?? { run };
  const offers = [
    ...(words.denials ?? []).map(denialOnce),
    ...(words.acts ?? []),
    ...holdOnce(fold, run, words.held, words.lifted, words.holder, words.unheld),
    ...assigneeOnce(fold, run, words.assignee, words.unassigned),
    ...(words.faults ?? []),
    ...(words.closeouts ?? []).map(closeoutOnce),
  ];
  return oncePast(fold, (o) => onceInvolved(run, o.step), offers).map(
    (o) =>
      upgraded({
        at,
        run,
        ...(o.step !== undefined ? { step: o.step } : {}),
        word: o.word,
        ...(o.note !== undefined ? { note: o.note } : {}),
        involved: onceInvolved(run, o.step),
        labels: o.step === undefined ? runLabels : (words.steps.find((s) => s.name === o.step)?.labels ?? { ...runLabels, step: o.step }),
        ...(o.call !== undefined ? { call: o.call } : {}),
        ...(o.try !== undefined ? { try: o.try } : {}),
        ...(o.source !== undefined ? { source: o.source } : {}),
        ...(o.actor !== undefined ? { actor: o.actor } : {}),
      }) as RunLine,
  );
}

/** The words of a record's subject kind, as an Event's request names it. */
const SUBJECT_KINDS = { agent: 'Agent', step: 'Step', program: 'Program' } as const satisfies Record<
  UngrantedRecord['subject']['holds'],
  string
>;

/**
 * A call no role granted, as the request an Event carries.
 * @param r The record of the call.
 */
const requestOf = (r: UngrantedRecord) =>
  ({
    subject: { kind: SUBJECT_KINDS[r.subject.holds], name: r.subject.name },
    verb: r.request.verb,
    resource: r.request.resource,
    subresource: r.request.subresource,
    name: r.request.name,
    factory: r.request.factory,
    command: r.request.command,
  }) satisfies EventRequest;

/**
 * What a person reads of a call no role granted: who made it, what it asked and where; a call outside a run carries its day, which tells
 * one day's record from the next's.
 * @param r The record of the call.
 */
const callWords = (r: UngrantedRecord) => {
  const q = r.request;
  const target = `${q.resource}${q.subresource === null ? '' : `/${q.subresource}`}${q.name === null ? '' : ` ${q.name}`}`;
  const where = q.factory === null ? '' : ` in ${q.factory}`;
  const word = q.command === null ? '' : ` (${q.command})`;
  const day = r.run === null ? ` · ${r.at.slice(0, 10)}` : '';
  return `${r.subject.holds} ${r.subject.name}: ${q.verb} ${target}${where}${word}${day}`;
};

/**
 * The lines the calls no role granted owe the feed: one `Ungranted` one-shot per record, about its step where it names a run and a step,
 * and about the store where it does not, its note the call in words (`callWords`) and its `request` the call as fields, each written once
 * per occurrence (`oncePast`). Pure.
 * @param fold What the feed has said so far.
 * @param at When the pass wrote.
 * @param records The records kept of calls no role granted.
 */
function ungrantedLines(fold: FeedFold, at: string, records: readonly UngrantedRecord[]) {
  const stepOf = (r: UngrantedRecord) => (r.run !== null && r.step !== null ? { run: r.run, step: r.step } : undefined);
  const offers = records.map((r) => ({
    r,
    once: {
      word: LINE_WORDS.Ungranted,
      note: callWords(r),
      request: requestOf(r),
      ...(r.step !== null ? { step: r.step } : {}),
    } satisfies Once,
  }));
  const recordOf = new Map<Once, UngrantedRecord>(offers.map((offer) => [offer.once, offer.r]));
  const aboutOf = (o: Once) => {
    const r = recordOf.get(o);
    const at_ = r === undefined ? undefined : stepOf(r);
    return at_ === undefined ? STORE_INVOLVED : onceInvolved(at_.run, at_.step);
  };
  const owed = new Set(
    oncePast(
      fold,
      aboutOf,
      offers.map((o) => o.once),
    ),
  );
  return offers.flatMap(({ r, once }) => {
    if (!owed.has(once)) return [];
    const labels: FeedLabels = {
      ...(r.run !== null ? { run: r.run } : {}),
      ...(r.factory !== null ? { factory: r.factory } : {}),
      ...(r.workflow !== null ? { workflow: r.workflow } : {}),
      ...(r.step !== null ? { step: r.step } : {}),
      agent: r.subject.name,
    };
    const base = { at, word: once.word, note: once.note, request: once.request, labels, involved: aboutOf(once) };
    const step = stepOf(r);
    return [upgraded(step === undefined ? { ...base, store: STORE } : { ...base, run: step.run, step: step.step })];
  });
}

/**
 * The lines a pass owes the feed: one for each run and each step whose word or note is not what the feed said of it last — a run the feed
 * has never named says each of its words once — one line for each one-shot the feed does not hold yet (`onceLines`), one `removed`
 * for each run the feed still names that the store no longer has, the store's pause put or lifted (`storeLines`) where the pass read
 * it (`pause`; nothing of the store where it is not given), and each factory's level that changed (`levelLines`) where the pass read the
 * levels (`levels`; nothing of them where they are not given), and each factory's conflicts that turned (`conflictLines`) where it read
 * them (`conflicts`), and the store's readiness where it moved (`readinessLines`) where it was handed the daemon's read (`readiness`).
 * Pure.
 *
 * A run the pass found at rest (`FeedWords.atRest`) owes a line only where a word moved: a note that moved alone, as a new wording of
 * the listing moves every finished run's, is not news of the run, and the feed keeps the note it said last.
 *
 * `now` is every run in the store, as the pass read it: a run not in it is a run that is gone — but for one of `unjudged`, which the pass
 * read and could not judge, and of which it says nothing. A removed run's steps get no line of their own.
 * @param fold What the feed has said so far, as folded (`foldFeed`).
 * @param now The words of every run in the store as the pass read it, by run id.
 * @param at When the pass wrote, an ISO time each line carries.
 * @param unjudged The ids of the runs the pass read and could not judge; none where not given.
 * @param pause The store's pause as the pass read it, or undefined where it read none.
 * @param levels Each factory's level in force, or undefined where the pass read none.
 * @param conflicts Each factory's `ConflictsPending` condition, or undefined where the pass read none.
 * @param readiness The store's readiness as the daemon last read it, or undefined where none was handed.
 * @param resumed Who last lifted the store's pause by hand, and the pause it lifted; undefined where none was left.
 * @param missing Each recorded factory's library adds, or undefined where the pass read none.
 * @param clashes Each card the triggers of its factory clash on, or undefined where the pass read no inbox.
 * @param waits Each card whose wait only a person can release, or undefined where the pass read no inbox.
 * @param ungranted The records of the calls no role granted, or undefined where the pass read none.
 * @param nemia Whether her session runs an older definition, as the daemon read it, or undefined where none was handed.
 */
export function feedChanges(
  fold: FeedFold,
  now: ReadonlyMap<string, FeedWords>,
  at: string,
  unjudged: ReadonlySet<string> = new Set(),
  pause?: FeedPause,
  levels?: FeedLevels,
  conflicts?: FeedConflicts,
  readiness?: FeedReadiness,
  resumed?: FeedResumed,
  missing?: FeedMissing,
  clashes?: FeedClashes,
  waits?: FeedWaits,
  ungranted?: readonly UngrantedRecord[],
  nemia?: FeedNemia,
) {
  const line = (run: string, step: string | undefined, said: FeedSaid, labels: FeedLabels) =>
    upgraded({
      at,
      run,
      ...(step !== undefined ? { step } : {}),
      ...saidKeys(said),
      involved: step === undefined ? { kind: 'Run', name: run } : { kind: 'Step', name: `${run}/${step}` },
      labels,
      ...(said.reason !== undefined ? { reason: said.reason } : {}),
      ...(said.on !== undefined ? { on: said.on } : {}),
      ...(said.via !== undefined ? { via: said.via } : {}),
    }) as RunLine;
  const out: Array<RunLine | StoreLine | FactoryLine> = [];
  for (const [id, words] of now) {
    const atRest = words.atRest === true;
    const runLabels = words.labels ?? { run: id };
    if (!same(fold.said.get(`Run/${id}`), words.run, atRest)) out.push(line(id, undefined, words.run, runLabels));
    for (const s of words.steps)
      if (!same(fold.said.get(`Step/${id}/${s.name}`), s, atRest))
        out.push(line(id, s.name, s, s.labels ?? { ...runLabels, step: s.name }));
    out.push(...onceLines(fold, at, id, words));
  }
  for (const key of fold.said.keys()) {
    const id = key.startsWith('Run/') ? key.slice('Run/'.length) : undefined;
    if (id !== undefined && !now.has(id) && !unjudged.has(id)) out.push(line(id, undefined, { word: REMOVED }, { run: id }));
  }
  return [
    ...out,
    ...storeChanges(fold, at, pause, levels, readiness, resumed, nemia),
    ...factoryChanges(fold, at, conflicts, missing),
    ...cardChanges(fold, at, clashes, waits),
    ...(ungranted === undefined ? [] : ungrantedLines(fold, at, ungranted)),
  ];
}

/** The cards' lines a pass owes: their clashes' where it read them (`clashLines`), their stalled waits' where read (`waitLines`). */
const cardChanges = (fold: FeedFold, at: string, clashes: FeedClashes | undefined, waits: FeedWaits | undefined) => [
  ...(clashes === undefined ? [] : clashLines(fold, at, clashes)),
  ...(waits === undefined ? [] : waitLines(fold, at, waits)),
];

/** The factories' lines a pass owes: their conflicts' where it read them (`conflictLines`), their adds' where it read them. Pure. */
const factoryChanges = (fold: FeedFold, at: string, conflicts: FeedConflicts | undefined, missing: FeedMissing | undefined) => [
  ...(conflicts === undefined ? [] : conflictLines(fold, at, conflicts)),
  ...(missing === undefined ? [] : addsLines(fold, at, missing)),
];

/**
 * The store's lines a pass owes: its pause's where the pass read it (`storeLines`), its factories' levels' where it read them, and its
 * readiness (`readinessLines`) and her session's definition (`nemiaLines`) where handed the daemon's read. Pure.
 */
const storeChanges = (
  fold: FeedFold,
  at: string,
  pause: FeedPause | undefined,
  levels: FeedLevels | undefined,
  readiness: FeedReadiness | undefined,
  resumed?: FeedResumed,
  nemia?: FeedNemia,
) => [
  ...(pause === undefined ? [] : storeLines(fold, at, pause, resumed)),
  ...(levels === undefined ? [] : levelLines(fold, at, levels)),
  ...(readiness === undefined ? [] : readinessLines(fold, at, readiness)),
  ...(nemia === undefined ? [] : nemiaLines(fold, at, nemia)),
];

/**
 * What one line of the feed says, without its time: `r-1  plan  awaiting approval  · approve it: …`, a daemon's `pid 4242  daemon
 * started  · …`, the store's `store  —  store paused by ann  · merging by hand  · since …`, or a factory's `acme  —  conflicts pending
 * · …`; the message `emitFeed` logs.
 * @param l The feed's line to say.
 */
export const feedSaidWords = (l: FeedLine) => {
  const who = isStoreLine(l) && l.by ? ` by ${l.by}` : '';
  const notes = [isStoreLine(l) ? l.why : undefined, l.note].filter((n) => n);
  const head = isRunLine(l)
    ? `${l.run}  ${l.step ?? '—'}`
    : isStoreLine(l)
      ? `${l.store}  —`
      : isFactoryLine(l)
        ? `${l.factory}  —`
        : `pid ${l.daemon}`;
  return `${head}  ${l.word}${who}${notes.map((n) => `  · ${n}`).join('')}`;
};

/**
 * One line of the feed, for a person: `10:02:13  r-1  plan  awaiting approval  · approve it: …`: what `nemia watch` prints of it.
 * @param l The feed's line to say.
 */
export const feedLineWords = (l: FeedLine) => `${l.at.slice(11, 19)}  ${feedSaidWords(l)}`;

/**
 * A line of the feed as its writer publishes it to the live readers in its process (`FeedHub`): the line, and the bytes it was written
 * at, from `from` to `to`, the cursor just after its newline.
 */
export type FeedPublished = { from: number; to: number; line: FeedLine };

/**
 * Where an append put its bytes, as its writer measured them (`recordFeed`): the file's size before it (`before`) and after it (`after`),
 * the lines it wrote, and `leading`, the newline it wrote first to end a line a writer died in, or `''`.
 */
export type FeedAppended = { lines: FeedLine[]; before: number; after: number; leading: string };

/**
 * Each line of an append with the bytes it was written at, for the live readers to take without reading the file (`FeedPublished`) — or
 * none, when the file grew by more than the append wrote: another writer appended between the size read before and the one after, and
 * where in that range this append's lines arrived is not known, so nothing is vouched for and a reader reads the file. Pure.
 */
export function publishedOf({ lines, before, after, leading }: FeedAppended) {
  const sized = lines.map((line) => ({ line, size: Buffer.byteLength(`${JSON.stringify(line)}\n`) }));
  const written = Buffer.byteLength(leading) + sized.reduce((a, b) => a + b.size, 0);
  if (after !== before + written) return [];
  let at = before + Buffer.byteLength(leading);
  return sized.map(({ line, size }) => {
    const from = at;
    at += size;
    return { from, to: at, line };
  });
}

/**
 * A word the feed keeps, and the note beside it, when there is one: what one line of it says of a run or of a step. And, where the pass
 * judged it (`feedWords`), the `reason` its line names, with its `on` or `via`: the code the listing set beside the word (`Listing`'s
 * `reason`, `runCodes`), never read back off it. A word folded off the feed carries none: two words are the same by their word and
 * note (`same`).
 */
export type FeedSaid = { word: string; note?: string; reason?: Reason; on?: WaitOn; via?: AnswerVia };

/**
 * What a pass judged of one run, in the words the feed keeps (`feedWords`): the run's, and each step's in the order they run; and
 * `atRest` when the pass found the run at rest (`atRest` in rest.ts), whose notes moving alone owe the feed no line (`feedChanges`).
 *
 * Beside the words, the one-shots the pass read of the run, each written once per occurrence and no part of any word: the calls its
 * steps were denied (`denials`), the acts a person took on it (`acts`, from `actsOf`), the faults the runtime journalled (`faults`, from
 * `faultsOf`), the closeouts its steps' current turns gave (`closeouts`, from `closeoutsOf`), the moment the hold on its record was put
 * (`held`) and the moment of the hold this pass lifted itself (`lifted`), which `holdOnce` pairs into a put and a lift, who put the
 * hold on the record (`holder`), which its put carries, and who last lifted a hold by hand (`unheld`), which that hold's lift carries;
 * and the run's assignee on the record (`assignee`) and how its last one ended (`unassigned`), which `assigneeOnce` pairs into a put and
 * an end.
 */
export type FeedWords = {
  run: FeedSaid;
  steps: Array<FeedSaid & { name: string; labels?: FeedLabels }>;
  atRest?: true;
  labels?: FeedLabels;
  denials?: readonly FeedDenial[];
  acts?: readonly Once[];
  faults?: readonly Once[];
  closeouts?: readonly FeedCloseout[];
  held?: string;
  lifted?: string;
  holder?: Actor;
  unheld?: { since: string; actor: Actor };
  assignee?: { at: string; actor?: Actor };
  unassigned?: { since: string; how: AssigneeEnd; actor?: Actor };
};

/**
 * A closeout a step's current turn gave, as the pass read it off the task's view: the step, the try it is of (from 1), what came back
 * (`said`) and what the run read of it (`read`: the closeout, or why it could not — `parseCloseout`'s error). A `closed out` one-shot is
 * written of it once (`closeoutOnce`); the closeout rides beside that line only as far as its log record (`emitFeed`), and the feed's file
 * keeps the line alone, so a review's findings or a spec's body costs `feed.jsonl` nothing.
 */
export type FeedCloseout = { step: string; try: number; said: unknown; read: Closeout | { error: string } };

/**
 * One call a step's sessions were denied, as a pass read it off the task's view: the step, the try it belongs to (from 1, as the task's
 * attempts are ordered), and the call in the runtime's words (`denialText`). What a `ToolDenied` one-shot is written from
 * (`denialLines`), in the order the runtime journalled them.
 */
export type FeedDenial = { step: string; try: number; call: string };

/**
 * The engine's word for a task, as the feed keeps it: every word of a session at work — `starting`, `working`, `quiescent`, `ending`,
 * `stopping`, `between-attempts` — is `running`, and every other word is itself. Total over the engine's words, so a word the runtime adds
 * fails the typecheck here until the feed says what it keeps of it.
 *
 * A session's live state moves between those words on its own, many times a step, and nothing of the run's judgement moves with it: a
 * feed that wrote each would write a line every few passes for every step at work, and a watcher waiting for a gate would read through
 * them. `ae watch` is where a session's own life is followed. `pending` (filed, waiting for a session slot), `needs-human`,
 * `input-required`, `idle`, `restarting` and the settled words are kept: each is something the run decides on, or a word the feed has
 * always kept as itself, so no line already in `feed.jsonl` changes meaning.
 */
const FEED_WORD: Record<EnginePhase | 'unknown', ListedPhase> = {
  pending: 'pending',
  starting: 'running',
  working: 'running',
  quiescent: 'running',
  'needs-human': 'needs-human',
  'input-required': 'input-required',
  idle: 'idle',
  restarting: 'restarting',
  'between-attempts': 'running',
  ending: 'running',
  stopping: 'running',
  succeeded: 'succeeded',
  failed: 'failed',
  stopped: 'stopped',
  unknown: 'unknown',
};

/**
 * The engine's word for a task as the feed keeps it (`FEED_WORD`). Pure.
 * @param word The engine's phase of the task, or `unknown`.
 */
export const feedPhase = (word: EnginePhase | 'unknown') => FEED_WORD[word];

/** The runs a person's hold on `run` waits for, none for a hold that names no run; null where nobody holds it, or it was called off. */
const holdingOn = (run: Pick<Run, 'hold'>, status: Assessment['status']) => (run.hold && status !== 'cancelled' ? run.hold.until : null);

/**
 * What the feed says of a run as a pass judged it: the listing `nemia get runs` prints (`listing`, handed the engine's words through
 * `feedPhase`), in the feed's words. Pure.
 *
 * Each step's word is its status as `nemia get runs` prints it (`shownStatus`), its reason the code the listing judged it by (`reason`),
 * and its note the note beside it there — the try due or on, the
 * gate and what answers it, how many times it was said to — which is where a person's writes show. Not its cost, which moves while nothing
 * is decided. A step that signed off blocked puts what it needs before that note (`needsNote`); on a cancelled run, a step that would
 * wait on a person says `stopped` instead, with no need (`CALLED_OFF`). The run's word is `assess`'s status —
 * `awaiting approval` at a gate, as `nemia decide` says it, and `failed` only where a step broke —
 * `(pruned)` beside it as `nemia get runs` says it, and its note who it waits on you for (`onYouWords`) — or, on a held run, what it is
 * held until (`holdWord`), and nobody is waited on; its reason is its status's, `Held` where the hold is its note (`runCodes`).
 *
 * One more departure from `nemia get runs`: a root the cap on runs in flight holds says `waiting for a run slot`, without the count in
 * flight, which moves with every other run's start and end while nothing of this one does.
 *
 * What a step's sessions were denied is no part of its word: each denial is a one-shot signal of its own (`denialLines`), written once
 * per denial, and `labelled.denials` is what the pass read of them.
 *
 * @param l The run's listing, as `nemia get runs` prints it.
 * @param run The run's record: whether it was pruned, and a person's hold on it.
 * @param closeoutOf How each step signed off, as `listing` was handed it: a step that signed off blocked says what it needs beside its
 *   word.
 * @param labelled The labels of the run and of each of its steps, from the one source a filing's labels come from (`stepLabels`), and the
 *   one-shots the pass read of the run beside them — the calls its steps were denied, a person's acts, the runtime's faults, the closeouts
 *   its steps gave, and the two moments a hold is paired by (`FeedWords`). The labels have one writer, the pass that files the steps:
 *   nothing here decides what a label is.
 */
export function feedWords(
  l: Listing,
  run: Pick<Run, 'pruned' | 'hold'>,
  { status }: Pick<Assessment, 'status'>,
  closeoutOf: (step: string) => Closeout | { error: string } | undefined = () => undefined,
  labelled: {
    run?: FeedLabels;
    step?: (step: string) => FeedLabels;
    denials?: readonly FeedDenial[];
    acts?: readonly Once[];
    faults?: readonly Once[];
    closeouts?: readonly FeedCloseout[];
    held?: string;
    lifted?: string;
    holder?: Actor;
    unheld?: { since: string; actor: Actor };
    assignee?: { at: string; actor?: Actor };
    unassigned?: { since: string; how: AssigneeEnd; actor?: Actor };
  } = {},
) {
  const waitingWords = onYouWords(l);
  const holding = holdingOn(run, status);
  const held = holding !== null;
  return {
    ...(labelled.run ? { labels: labelled.run } : {}),
    ...(labelled.denials?.length ? { denials: labelled.denials } : {}),
    ...(labelled.acts?.length ? { acts: labelled.acts } : {}),
    ...(labelled.faults?.length ? { faults: labelled.faults } : {}),
    ...(labelled.closeouts?.length ? { closeouts: labelled.closeouts } : {}),
    ...pairedOf(labelled),
    run: {
      word: `${status}${run.pruned ? ' (pruned)' : ''}`,
      ...(held && run.hold
        ? { note: holdWord(l.holding ?? [], run.hold) }
        : waitingWords.length
          ? { note: `waiting on you: ${waitingWords.join(', ')}` }
          : {}),
      ...said(runCodes(status, holding, l.steps)),
    },
    steps: l.steps.map((s) => {
      const labels = labelled.step?.(s.name);
      const calledOff = status === 'cancelled' && waitsOf(s.reason);
      const note = [calledOff ? '' : needsNote(closeoutOf(s.name)), s.note].filter(Boolean).join(' · ');
      return {
        name: s.name,
        word: calledOff ? CALLED_OFF.word : s.on === 'limit' ? SLOT_WAIT : shownStatus(s),
        ...(note ? { note } : {}),
        ...(calledOff ? said(CALLED_OFF) : said(s)),
        ...(labels ? { labels } : {}),
      };
    }),
  };
}

/**
 * What a step of a cancelled run that would wait on a person says instead: `stopped`, reason `Stopped`, which waits on nobody. A run called
 * off files nothing more, so nobody can answer it; what the step asked stays in its closeout, read by
 * `nemia step <run> <step>` and the run's page (`stepTry`), not on its line.
 */
const CALLED_OFF = { word: 'stopped', reason: 'Stopped' } as const;

/** What a line says of its codes: its reason, and its `on` or `via` where it has one. */
const said = ({ reason, on, via }: { reason: Reason; on?: WaitOn; via?: AnswerVia }) => ({
  reason,
  ...(on ? { on } : {}),
  ...(via ? { via } : {}),
});

/**
 * The longest `needs` the feed carries. A feed line is one line of `nemia watch`, and a step's `needs` is the agent's, of any length: past
 * this it is clipped, and `nemia decide` has it whole.
 */
const NEEDS_CAP = 200;

/**
 * What a step that signed off blocked needs, for its line in the feed: `needs: <its closeout's needs>`, one line (`oneLine`) — or nothing,
 * for a step that did not sign off blocked or said nothing it needs. Its word says `BLOCKED` already (`listing`); this is the question, so
 * a watcher does not have to run `nemia decide` to read it. Pure.
 */
const needsNote = (c: Closeout | { error: string } | undefined) => {
  const needs = c && !('error' in c) && c.outcome === 'blocked' && typeof c.needs === 'string' ? oneLine(c.needs, NEEDS_CAP) : '';
  return needs ? `needs: ${needs}` : '';
};
