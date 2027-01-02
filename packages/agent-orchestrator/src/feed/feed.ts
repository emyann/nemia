/**
 * The workflow layer's feed: one line for each change in what the tick judged of a run or of a step, one from each daemon once it has
 * taken the store (`startedLine`), one for each pause of the store put and lifted (`storeOnce`), and one for each change of a factory's
 * of its conflicts pending or settled (`conflictLines`), of the store's readiness (`readinessLines`), and of a proposal (`ProposalLine`),
 * appended to the `feed` table of the keyspace, and read by `nemia watch`.
 *
 * The engine keeps a feed of what happened to its tasks (`engine/feed.jsonl`: filed, started, ended, settled). What the workflow layer
 * decides on top of it — a step at its gate, one that signed off blocked, a loop out of rounds, a run waiting on another, a person's
 * approval — is a pass's judgement, gone with the pass. This is where it is written down, as it changes, so a watcher reads it here
 * rather than asking again.
 *
 * **A report, never an input.** The daemon writes it — its tick, and `up` once it holds the store — but for a proposal's lines, which the
 * Proposal door writes in the transaction of the move each says (`src/proposal/proposal.store.ts`). Nothing reads it to decide: every pass
 * judges from the world (`assess`), and a feed deleted by hand costs the history, not a decision.
 *
 * **What a pass compares against is the feed itself**, folded (`foldFeed`): not a copy of the last words kept in memory, which a
 * restarted daemon would not have, and not the run's record, which `nemia record` prints and the tick would then rewrite on every change. A
 * process keeps the fold it has read so far with the id of the last row it read (`FeedMemo`), so a pass reads only the lines written
 * since —
 * its own and any other writer's. The feed keeps its newest lines alone, and carries the fold of those it dropped (`feed_folded`), so a
 * process with no fold starts from that one and reads the lines kept once: what it holds is the fold of every line ever written. So a
 * restart writes nothing for what did not change, and a `nemia tick` typed beside `nemia up` is read by the daemon's next pass rather
 * than said again. A run at rest whose words stand writes nothing when only its notes are worded anew, so a new wording does not say
 * again every run long finished.
 *
 * **The cursor is the row's**: the id of the last row a read has read, 0 before the first, handed to a reader as opaque text
 * (`feedCursorText`, `cursor.ts`). A row is whole or not there, so a read never passes a line half written. A cursor of the feed of
 * before the table, a byte offset, or one past the end or before the lines the feed keeps, is `expired` (`feedCursorRead`): the reader
 * starts again from the end it is given.
 *
 * Pure: the line, the fold, what a pass owes and what it judged of a run in the feed's words (`feedWords`). The table — read, appended to
 * and followed — is `feed.store.ts`'s, and the verbs hand the rest of the package what it needs.
 */
import { onYouWords, shownStatus, type ListedPhase, type Listing } from '../list/list.ts';
import { holdOf, type Waited } from '../wait-point/wait-point.ts';
import type { EnginePhase } from '../views/views-words.ts';
import { type AssigneeEnd, oneLine, type Run } from '../record/record.ts';
import type { Assessment } from '../tick/assess.ts';
import type { Closeout } from '../closeout/index.ts';
import { holdWord } from '../wait/wait.ts';
import { SLOT_WAIT } from '../cap/cap.ts';
import { runCodes, stepAtWork, type AnswerVia, type WaitOn } from '../phase/phase.ts';
import { openJoins } from '../joined/index.ts';
import { takeoverLine, type DaemonStanding } from '../daemon/index.ts';
import {
  DAEMON_STARTED,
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
import { denialOnce, onceInvolved, onceKey, takenBack, type FeedDenial } from './denied-once.ts';
import { currentOf } from '../former-reason/former-reason.ts';
import type { Actor, Decided, EventRequest, EventWaits, LifecycleVersion, Readiness } from 'objects';
import { askedIn, askedOf, type Asked, type Waiting } from './asked.ts';
import { owed } from './line-owed.ts';
import type { UngrantedRecord } from '../role/ungranted.model.ts';
import type { ConflictsDue } from '../../contracts/conflicts-said.contract.ts';
import type { AddsMissingDue } from '../../contracts/adds-missing-said.contract.ts';

export { DAEMON_STARTED, REMOVED, LINE_WORDS };
export type { FeedDenial, InvolvedKind, Reason };

/** The version every line this `nemia` writes is stamped with; a line with none is upgraded on read (`upgraded`). */
export const FEED_VERSION = 'nemia/v1';

/**
 * What a signal is about: a run by its id, one of its steps (`<run>/<step>`), a daemon by its pid, the store (`STORE`), or a factory or
 * a proposal by its name.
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
 * `message` a person reads. And, on a `ToolDenied` or a `ToolUnchecked` one-shot alone, the `call` the harness refused, as `denialText`
 * spells it, and `try`, the step's try it belongs to, from 1 — the two fields a selector matches a denial by, and the two the tick counts
 * the denials already written by. And, on a step's line that waits on a person alone, what the wait is of (`Asked`). And, on a lifecycle
 * event alone, the version of its promise (`lifecycle`), which is what tells a program's line from a person's; one of a step has its `try`.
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
  lifecycle?: LifecycleVersion;
} & Asked;

/**
 * A run's line of the feed: when, which run, which step of it (none for the run's own line), the word the tick judged, and the note beside
 * it — and what a v1 line signs it with (`Line`). A line of a person's act — an approval, a call-off, a hold put — carries who acted
 * (`actor`, objects' `Actor`) where the record says, and an answer's whose decision they say it was (`decided`), which are no part of
 * what tells one occurrence from another (`onceKey`).
 */
export type RunLine = { at: string; run: string; step?: string; word: string; note?: string; actor?: Actor; decided?: Decided } & Line;

/** A daemon's line of the feed: when, its pid, that it started, and how the daemon before it ended. */
export type DaemonLine = { at: string; daemon: number; word: typeof DAEMON_STARTED; note?: string } & Line;

/**
 * The one name a line of the store carries (`involved {kind: 'Store', name: 'store'}`): the feed is one store's, so there is one store to
 * be about.
 */
export const STORE = 'store';

/**
 * The store's line of the feed: when, which store (`STORE`), the word — its pause put or lifted (`storeOnce`), its readiness
 * (`readinessLines`), or the processes of a finished run the daemon's teardown sweep ended
 * (`leftEndedLine`), or that a finished run's folders are to go or went (`foldersLine`) — and the note beside it: the moment the pause
 * was put, each missing piece a run waits on with its fix, or the run and each process ended. A put carries who put the pause (`by`), the
 * person's words for why (`why`) and the caller who put it (`actor`), each where the pause's file says it, never in the note, which pairs
 * the put with its lift. Of no run, so it carries no run's labels — a line of processes ended the run's id alone (`labels.run`) — and a
 * subscription scoped to a factory is handed it as it is handed a daemon's.
 */
export type StoreLine = { at: string; store: string; word: string; note?: string; by?: string; why?: string; actor?: Actor } & Line;

/**
 * A factory's line of the feed: when, which factory, the word — its upgrade's conflicts pending or settled (`conflictLines`) — and the
 * note beside it, the `ConflictsPending` condition's message. Of no run: it carries its factory's label alone (`labels.factory`).
 */
export type FactoryLine = { at: string; factory: string; word: string; note?: string } & Line;

/**
 * A proposal's line of the feed: when, which proposal, the word — filed and awaiting approval, approved, declined, applied, not applied, or
 * its approval lapsed — and the note beside it, its title first. An approval's and a decline's say who (`actor`), and whose decision
 * it was where they said (`decided`). Labelled with its
 * factory, and with the run, step and agent that proposed it where it has them. Written by the Proposal door alone (`proposalLine`,
 * `src/proposal/news.ts`).
 */
export type ProposalLine = { at: string; proposal: string; word: string; note?: string; actor?: Actor; decided?: Decided } & Line;

/**
 * One line of the feed: a run's (`RunLine`), a daemon's (`DaemonLine`), the store's (`StoreLine`), a factory's (`FactoryLine`) or a
 * proposal's (`ProposalLine`).
 */
export type FeedLine = RunLine | DaemonLine | StoreLine | FactoryLine | ProposalLine;

/**
 * Whether `line` is a run's line, which the fold, a subscription's scope and the board's events read by its run.
 * @param line The feed's line to judge.
 */
export const isRunLine = (line: FeedLine): line is RunLine => 'run' in line;

/**
 * Whether `line` is the store's (`StoreLine`): its pause put or lifted.
 * @param line The feed's line to judge.
 */
export const isStoreLine = (line: FeedLine): line is StoreLine => 'store' in line;

/**
 * Whether `line` is a factory's (`FactoryLine`): its upgrade's conflicts pending or settled.
 * @param line The feed's line to judge.
 */
export const isFactoryLine = (line: FeedLine): line is FactoryLine => 'factory' in line;

/**
 * Whether `line` is a proposal's (`ProposalLine`): filed, answered, applied or not.
 * @param line The feed's line to judge.
 */
export const isProposalLine = (line: FeedLine): line is ProposalLine => 'proposal' in line;

/**
 * What `line` is about, read off its `involved` where it has one and derived from its `run` and `step` where it has not, so a v0 line and
 * the v1 line of the same thing come to the same thing: a run by its id, a step as `<run>/<step>`, a daemon by its pid, the store, a
 * factory and a proposal by their names. Pure.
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
        : isProposalLine(line)
          ? { kind: 'Proposal', name: line.proposal }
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
 * usually writes, and nothing but the pass that lifted it can know that. A line built with its own `waits` keeps it the same way, and one
 * built with none waits where its reason does (`waitsOf`): a proposal's line says its wait, since `NotApplied` waits or not by what
 * happened.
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
 * A line the daemon's teardown sweep writes of a finished run `run`: the store's, labelled with the run alone, built from its own fields.
 */
const sweepLine = (reason: 'LeftEnded' | 'FoldersDue' | 'FoldersGone', run: string, note: string, at: string) =>
  upgraded({
    at,
    store: STORE,
    word: LINE_WORDS[reason],
    note,
    involved: { kind: 'Store', name: STORE },
    labels: { run },
    reason,
  }) as StoreLine;

/**
 * The line the daemon's teardown sweep writes once it has ended the processes a finished run `run` left running, at `at`, `note` naming the
 * run and each process (`leftLineNote`): the store's, labelled with the run alone, so a subscription scoped to that run is handed it.
 * Built from its own fields. Pure.
 * @param run The id of the finished run whose processes were ended.
 * @param note The words naming the run and each process ended.
 * @param at When the sweep ended them, an ISO time.
 */
export const leftEndedLine = (run: string, note: string, at: string) => sweepLine('LeftEnded', run, note, at);

/**
 * The line the daemon's teardown sweep writes of the folders or the transcripts of a finished run `run`, at `at`: that they are to go
 * (`FoldersDue`), a week before at the least, or that they went (`FoldersGone`): the store's, labelled with the run alone, as
 * `leftEndedLine`'s. Pure.
 * @param reason Whether they are to go or went.
 * @param run The run's id.
 * @param note The words naming the run, what goes, its size and when.
 * @param at When it was written, an ISO time.
 */
export const foldersLine = (reason: 'FoldersDue' | 'FoldersGone', run: string, note: string, at: string) =>
  sweepLine(reason, run, note, at);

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
export type FeedFold = {
  said: Map<string, FeedSaid>;
  shots: Map<string, number>;
  /** How many `ToolDenied` lines of each key of `shots` name each call: what `takenBack` reads a denial later found unjudged off. */
  denied: Map<string, Map<string, number>>;
  /** The `Clash/` and `Wait/` keys of `said` whose last word is a clash or a stalled wait: what a pass settles,
  read without walking `said`. */
  standing: Set<string>;
  /** The notes of each put the feed holds, by the put's key up to its note (`putKey`): what a lift is read off, without walking `shots`. */
  puts: Map<string, Set<string>>;
  /** The keys of `said` and `shots` that are of each run, by the run's id: what a `removed` forgets, without walking either. */
  ofRun: Map<string, Set<string>>;
};

/** A fold of nothing. */
export const freshFold = () =>
  ({ said: new Map(), shots: new Map(), denied: new Map(), standing: new Set(), puts: new Map(), ofRun: new Map() }) satisfies FeedFold;

/**
 * A process's fold of the feed, as far as it has read it: the id of the row it read to (`cursor`). A memo whose cursor is past the feed's
 * end is of another feed, and one whose cursor is before the floor has lines it never read gone: each starts again from the fold the feed
 * carries (`feedPass`).
 */
export type FeedMemo = { cursor: number; fold: FeedFold };

/** A fold of nothing: what a process that has read no feed starts from. */
export const freshMemo = () => ({ cursor: 0, fold: freshFold() }) satisfies FeedMemo;

/** Where the fold keeps what a line is about, derived the same from a v0 line and a v1 one. */
const foldKey = (involved: Involved) => `${involved.kind}/${involved.name}`;

/**
 * Where the fold keeps the conflicts last said of the factory `factory`: no `Run/` or `Step/` key, so no `removed` forgets
 * it.
 */
const conflictsKey = (factory: string) => `Conflicts/${factory}`;

/** Where the fold keeps what was last said of the factory `factory`'s library adds: no `Run/` or `Step/` key, as `conflictsKey`. */
const addsKey = (factory: string) => `Adds/${factory}`;

/** Where the fold keeps what was last said of the card `card` of the factory `factory` clashing: no `Run/` or `Step/` key, as `addsKey`. */
const clashKey = (factory: string, card: string) => `Clash/${factory}/${card}`;

/** The key the fold keeps the last word said of a card's stalled wait under: per factory and card, never a run's. */
const waitKey = (factory: string, card: string) => `Wait/${factory}/${card}`;

/** Where the fold keeps the store's readiness last said: no `Run/` or `Step/` key, so no `removed` forgets it. */
const READINESS_KEY = 'Readiness/store';

/** Where the fold keeps the word last said of her session's definition, a key of its own as `READINESS_KEY` is. */
const NEMIA_KEY = 'Nemia/session';
/** The reason `line` names, its own where it has one, else the word's by the table. */
const reasonOfLine = (line: FeedLine, involved: Involved) => (line.reason ?? reasonOf(line, involved.kind)) satisfies Reason;

/** A run and every step and one-shot of it taken out of the fold: what a `removed` line says the store no longer has. */
function forget(fold: FeedFold, run: string) {
  fold.said.delete(foldKey({ kind: 'Run', name: run }));
  for (const key of fold.ofRun.get(run) ?? []) {
    fold.said.delete(key);
    fold.shots.delete(key);
    fold.denied.delete(key);
  }
  fold.ofRun.delete(run);
  for (const reason of PUT_REASONS) fold.puts.delete(putKey(onceInvolved(run, undefined), reason));
}

/** The reasons whose puts the fold indexes (`FeedFold.puts`): a hold's, an assignee's and the store's pause. */
const PUT_REASONS = ['HoldPut', 'AssigneePut', 'StorePaused'] as const;

/** A put's key up to its note, which `FeedFold.puts` is by: where a put of `reason` about `involved` is, whatever its note. */
const putKey = (involved: Involved, reason: Reason) => onceKey(involved, reason, undefined, '');

/** The run a thing is of, by what it is about: a run's own name, a step's run, none for any other. */
const runOf = (involved: Involved) =>
  involved.kind === 'Run' ? involved.name : involved.kind === 'Step' ? involved.name.slice(0, involved.name.indexOf('/')) : undefined;

/** Files `key`, said or counted of `involved`, under its run in `fold.ofRun`, where it is of one. */
const filed = (fold: FeedFold, involved: Involved, key: string) => {
  const run = runOf(involved);
  if (run === undefined) return;
  const keys = fold.ofRun.get(run);
  if (keys) keys.add(key);
  else fold.ofRun.set(run, new Set([key]));
};

/** Counts one occurrence of the one-shot `line` says, under its key (`onceKey`). */
const counted = (fold: FeedFold, line: FeedLine, involved: Involved, reason: Reason) => {
  const key = onceKey(involved, reason, line.try, line.note);
  fold.shots.set(key, (fold.shots.get(key) ?? 0) + 1);
  filed(fold, involved, key);
  if (reason === 'ToolDenied' && line.call !== undefined) {
    const calls = fold.denied.get(key) ?? new Map<string, number>();
    fold.denied.set(key, calls.set(line.call, (calls.get(line.call) ?? 0) + 1));
  }
  if ((line.try ?? 0) !== 0 || !PUT_REASONS.some((r) => r === reason)) return;
  const at = putKey(involved, reason);
  const notes = fold.puts.get(at);
  if (notes) notes.add(line.note ?? '');
  else fold.puts.set(at, new Set([line.note ?? '']));
};

/**
 * Each run's line folded onto what came before, keyed by what it is about (`involvedOf`), so a feed of v0 lines and one of v1 lines fold
 * to the same state: the last word said of each run and step wins, a `removed` forgets a run and everything of it, and a one-shot goes to
 * its own count and never to a step's last word. The store's one-shots are counted as a run's are (`storeOnce` reads them back), and a
 * `removed` leaves them, being of no run; a readiness line the last said of the store's readiness (`READINESS_KEY`, `readinessLines`
 * reads it back); any other
 * store line — a code a newer `nemia` names — is no word the fold keeps. A factory's conflicts line is the last word said of its conflicts
 * (`conflictsKey`, `conflictLines` reads it back), and any other factory line is passed. A daemon's line is no run's, and a
 * proposal's is passed too: its door says each move once. A lifecycle event is passed as well: it is no word a person was told, and what
 * was told of it is remembered beside its run (`src/runs/events.store.ts`). Pure.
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
    if (!isRunLine(l) || l.lifecycle !== undefined) continue;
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
    const key = foldKey(involved);
    fold.said.set(key, { ...saidOf(l), ...said({ ...l, reason }) });
    filed(fold, involved, key);
  }
  return fold;
}

/**
 * The store's line `l` folded: a one-shot counted, the store's readiness kept as the last word said of it,
 * any other passed — the processes a finished run left running that the teardown sweep ended (`LeftEnded`) and the keeper's beats that
 * began to fail (`NemiaUnkept`) among them, deeds with no
 * word to stand, so it moves no pause or readiness.
 */
function foldStore(fold: FeedFold, l: StoreLine) {
  const involved = involvedOf(l);
  const reason = reasonOfLine(l, involved);
  if (isOnce(reason)) counted(fold, l, involved, reason);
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
  if ((reason === 'TriggersClash' || reason === 'ClashSettled') && card !== undefined) {
    fold.said.set(clashKey(l.factory, card), { ...saidOf(l), reason });
    standingAs(fold, clashKey(l.factory, card), reason === 'TriggersClash');
  }
  if ((reason === 'CardWaitStalled' || reason === 'CardWaitFreed') && card !== undefined) {
    fold.said.set(waitKey(l.factory, card), { ...saidOf(l), reason });
    standingAs(fold, waitKey(l.factory, card), reason === 'CardWaitStalled');
  }
}

/** Keeps `key` in `fold.standing` while `stands`, and takes it out when it does not. */
const standingAs = (fold: FeedFold, key: string, stands: boolean) => {
  if (stands) fold.standing.add(key);
  else fold.standing.delete(key);
};

/** The word, the note and what blocks that `line` says, as the fold keeps them. */
const saidOf = (line: FeedLine) => ({
  word: line.word,
  ...(line.note !== undefined ? { note: line.note } : {}),
  ...(line.blockers !== undefined ? { blockers: line.blockers } : {}),
});

/** The word and the note of a said, and what it says of a wait on a person, as a line carries them. */
const saidKeys = (said: FeedSaid) => ({
  word: said.word,
  ...(said.note !== undefined ? { note: said.note } : {}),
  ...askedIn(said),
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
 * Who acted (`actor`) and whose decision they say it was (`decided`) ride on the line and are no part of that identity: the same act read
 * with and without either is one occurrence.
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
  decided?: Decided;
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
 * once however many passes read it, and a restarted daemon, whose fold is the whole feed, writes it neither again nor never.
 *
 * **One occurrence is offered once.** Nothing here can tell two offers of one occurrence from two occurrences — that is what counting by
 * place means — so whoever offers is what keeps them apart: `holdOnce` leaves the absence rule silent about the hold the pass itself
 * lifted, rather than offering the same lift twice and trusting this to notice.
 *
 * A line whose occurrence has since moved to another reason holds no place: `back` says how many of each key's are so (`takenBack`).
 */
function oncePast(fold: FeedFold, about: About, offers: readonly Once[], back: ReadonlyMap<string, number> = new Map()) {
  const walked = new Map<string, number>();
  const out: Once[] = [];
  for (const o of offers) {
    const involved = about(o);
    const key = onceKey(involved, reasonOf(o, involved.kind), o.try, o.note);
    const nth = walked.get(key) ?? 0;
    walked.set(key, nth + 1);
    if (nth < (fold.shots.get(key) ?? 0) - (back.get(key) ?? 0)) continue;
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
  for (const note of fold.puts.get(putKey(involved, 'HoldPut')) ?? []) {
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
  const ended = (note: string) =>
    (['AssigneeGivenBack', 'AssigneeLapsed'] as const).some((reason) => fold.shots.has(onceKey(involved, reason, undefined, note)));
  for (const note of fold.puts.get(putKey(involved, 'AssigneePut')) ?? []) {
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
  for (const note of fold.puts.get(putKey(STORE_INVOLVED, 'StorePaused')) ?? []) {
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
 * none. A standing word, kept in the fold under a key of its own (`READINESS_KEY`): read off the feed's own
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
  const ended = [...fold.standing].flatMap((key) => {
    if (!key.startsWith('Clash/') || now.has(key)) return [];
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
  const ended = [...fold.standing].flatMap((key) => {
    if (!key.startsWith('Wait/') || now.has(key)) return [];
    const [factory = '', ...rest] = key.slice('Wait/'.length).split('/');
    const card = rest.join('/');
    return [line(factory, card, 'CardWaitFreed', `card ${card} waits on no card only a person can release`)];
  });
  return [...begun, ...ended];
}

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
  return oncePast(fold, (o) => onceInvolved(run, o.step), offers, takenBack(fold.denied, run, words.denials ?? [])).map(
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
        ...(o.decided !== undefined ? { decided: o.decided } : {}),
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
 * The lines a pass owes the feed: one for each run and each step whose word, note or blockers owe one (`lineOwed`) — a run the feed
 * has never named says each of its words once — one line for each one-shot the feed does not hold yet (`onceLines`), one `removed`
 * for each run the feed still names that the store no longer has, the store's pause put or lifted (`storeLines`) where the pass read
 * it (`pause`; nothing of the store where it is not given), and each factory's conflicts that turned (`conflictLines`) where it read
 * them (`conflicts`), and the store's readiness where it moved (`readinessLines`) where it was handed the daemon's read (`readiness`).
 * Pure.
 *
 * A run the pass found at rest (`FeedWords.atRest`), or only counted again (`FeedWords.counted`), owes a line only where a word or what
 * blocks moved: a note that moved alone, or a word whose codes are those said last, as a new wording of the listing moves every
 * finished run's, is not news of the run, and the feed keeps what it said last. Nor is a prune (`FeedWords.pruned`): a run pruned waits
 * on nobody and ended as it did before, so it is told as a run at rest.
 *
 * `now` is the runs reconciled since the last emit, as they were read: a run absent from it says nothing, since the working set holds only
 * the runs not finished. A run is removed only where `gone` names it: the store no longer has it. A removed run's steps get no line of
 * their own.
 * @param fold What the feed has said so far, as folded (`foldFeed`).
 * @param now The words of each run reconciled since the last emit, by run id.
 * @param at When the pass wrote, an ISO time each line carries.
 * @param gone The ids of the runs the store no longer has, which the feed names removed once; none where not given.
 * @param pause The store's pause as the pass read it, or undefined where it read none.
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
  gone: ReadonlySet<string> = new Set(),
  pause?: FeedPause,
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
    const atRest = words.atRest === true || words.counted === true || words.pruned === true;
    const runLabels = words.labels ?? { run: id };
    if (owed(fold.said.get(`Run/${id}`), words.run, atRest)) out.push(line(id, undefined, words.run, runLabels));
    for (const s of words.steps)
      if (owed(fold.said.get(`Step/${id}/${s.name}`), s, atRest)) out.push(line(id, s.name, s, s.labels ?? { ...runLabels, step: s.name }));
    out.push(...onceLines(fold, at, id, words));
  }
  for (const id of gone) if (fold.said.has(`Run/${id}`)) out.push(line(id, undefined, { word: REMOVED }, { run: id }));
  return [
    ...out,
    ...storeChanges(fold, at, pause, readiness, resumed, nemia),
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
 * The store's lines a pass owes: its pause's where the pass read it (`storeLines`), and its
 * readiness (`readinessLines`) and her session's definition (`nemiaLines`) where handed the daemon's read. Pure.
 */
const storeChanges = (
  fold: FeedFold,
  at: string,
  pause: FeedPause | undefined,
  readiness: FeedReadiness | undefined,
  resumed?: FeedResumed,
  nemia?: FeedNemia,
) => [
  ...(pause === undefined ? [] : storeLines(fold, at, pause, resumed)),
  ...(readiness === undefined ? [] : readinessLines(fold, at, readiness)),
  ...(nemia === undefined ? [] : nemiaLines(fold, at, nemia)),
];

/**
 * A word the feed keeps, and the note beside it, when there is one: what one line of it says of a run or of a step. And, where the pass
 * judged it (`feedWords`), the `reason` its line names, with its `on` or `via`: the code the listing set beside the word (`Listing`'s
 * `reason`, `runCodes`), never read back off it. A word folded off the feed carries its line's. And on a step that waits on a
 * person, what the wait is of (`Asked`). Whether a said owes a line, having said another, is `owed`'s.
 */
export type FeedSaid = { word: string; note?: string; reason?: Reason; on?: WaitOn; via?: AnswerVia } & Asked;

/**
 * What a pass judged of one run, in the words the feed keeps (`feedWords`): the run's, and each step's in the order they run; and
 * `atRest` when the pass found the run at rest (`atRest` in rest.ts), whose notes, or words for the same state,
 * moving alone owe the feed no line (`feedChanges`), nor where `counted`: all the pass did of a run otherwise at rest was write its
 * stats' rows, as after a release that counts its clock anew, nor where `pruned`: its worktrees are gone, and it waits on nobody.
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
  counted?: true;
  pruned?: true;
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
 * keeps the line alone, so a review's findings or a spec's body costs the feed table nothing.
 */
export type FeedCloseout = { step: string; try: number; said: unknown; read: Closeout | { error: string } };

/**
 * The engine's word for a task, as the feed keeps it: every word of a session at work — `starting`, `working`, `quiescent`, `ending`,
 * `stopping`, `between-attempts` — is `running`, and every other word is itself. Total over the engine's words, so a word the runtime adds
 * fails the typecheck here until the feed says what it keeps of it.
 *
 * A session's live state moves between those words on its own, many times a step, and nothing of the run's judgement moves with it: a
 * feed that wrote each would write a line every few passes for every step at work, and a watcher waiting for a gate would read through
 * them. `nemia get runs` says where a session at work stands. `pending` (filed, waiting for a session slot), `needs-human`,
 * `input-required`, `idle`, `restarting` and the settled words are kept: each is something the run decides on, or a word the feed has
 * always kept as itself, so no line already in the feed table changes meaning.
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

/** The runs and cards a hold on `run` waits for, none for a hold that names none; null where nobody holds it, or it was called off. */
const holdingOn = (run: Waited, status: Assessment['status']) => {
  const held = status === 'cancelled' ? undefined : holdOf(run);
  return held ? [...held.until, ...(held.cards ?? [])] : null;
};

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
 * with no word of a prune, which changes nothing of how the run ended (`pruned` beside the words), and its note who it waits on you for
 * (`onYouWords`) — or, on a held run, what it is held until (`holdWord`), and nobody is waited on; its reason is its status's, `Held`
 * where the hold is its note (`runCodes`).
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
 *   its steps gave, and the two moments a hold is paired by (`FeedWords`); and what stops a step and how much it asks (`waitOf`), read only
 *   of a step whose reason waits on a person, on a run nobody called off or pruned. The labels have one writer, the pass that files the
 *   steps: nothing here decides what a label is.
 */
export function feedWords(
  l: Listing,
  run: Pick<Run, 'pruned' | 'hold' | 'steps' | 'cancelledAt'>,
  { status }: Pick<Assessment, 'status'>,
  closeoutOf: (step: string) => Closeout | { error: string } | undefined = () => undefined,
  labelled: {
    run?: FeedLabels;
    step?: (step: string) => FeedLabels;
    waitOf?: (step: string, reason: Reason) => Waiting;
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
    ...(run.pruned ? { pruned: true as const } : {}),
    ...(labelled.run ? { labels: labelled.run } : {}),
    ...(labelled.denials?.length ? { denials: labelled.denials } : {}),
    ...(labelled.acts?.length ? { acts: labelled.acts } : {}),
    ...(labelled.faults?.length ? { faults: labelled.faults } : {}),
    ...(labelled.closeouts?.length ? { closeouts: labelled.closeouts } : {}),
    ...pairedOf(labelled),
    run: {
      word: status,
      ...(held && holdOf(run)
        ? { note: holdWord(l.holding ?? [], holdOf(run)) }
        : waitingWords.length
          ? { note: `waiting on you: ${waitingWords.join(', ')}` }
          : {}),
      ...said(runCodes(status, holding, l.steps, openJoins(run).length > 0 && !stepAtWork(l.steps))),
    },
    steps: l.steps.map((s) => {
      const labels = labelled.step?.(s.name);
      const waits = waitsOf(s.reason);
      const calledOff = status === 'cancelled' && waits;
      const note = [calledOff ? '' : needsNote(closeoutOf(s.name)), s.note, calledOff ? '' : s.awaited?.words].filter(Boolean).join(' · ');
      return {
        name: s.name,
        word: calledOff ? CALLED_OFF.word : s.on === 'limit' ? SLOT_WAIT : shownStatus(s),
        ...(note ? { note } : {}),
        ...(calledOff ? said(CALLED_OFF) : said(s)),
        ...(waits && !calledOff && !run.pruned ? askedOf(s, labelled.waitOf?.(s.name, s.reason)) : {}),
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
