/**
 * Claude Code attached to the engine's process on the Agent SDK: a session run by `query()` in the process that holds the engine's
 * attached sessions, durable by resume rather than by detaching.
 *
 * - **Who holds them.** One process at a time, the one whose engine took `hold` in a scope: it spawns, adopts and resumes. Any other
 *   engine reads the run files and writes a stop, or words to say, beside one; a Claude Code task it starts runs as a job
 *   (`claudeCodeOps`).
 * - **Let go.** As the holder's scope closes, the new calls of each session with none in flight are held at their hook, it waits at
 *   most `LET_GO_MS` for each call in flight to end, then writes each session `parked` and ends its Claude Code through the SDK — an
 *   `interrupt` and the end of its input — so it prints what it spent and saves its total for the resume to carry on, killing only
 *   what outlives the bound; a call held at its hook then is never written in flight, nor run. A call that belongs to a call in
 *   flight is answered throughout, or the call it belongs to could never end and the let-go would wait on what it forbids. Past the
 *   bound the call in flight is cut, kept on the run file as `calling` and said on the log, so the next holder resumes the session
 *   told which call did not finish.
 * - **Taken up.** On each look, a holder adopts a session parked, or one whose holder's process is gone: it kills what is left of its
 *   Claude Code's process group, unless that pid is another process's now (`childOf`), and resumes it under the same session id, told
 *   it was paused (`CARRY_ON`), or, when its holder ended mid-call, which call did not finish (`crashNote`). It is handed what is
 *   left of its attempt's spend cap, never the whole cap again (`capLeft`, `src/core/cap.ts`), and one that has spent it all is
 *   ended `failed` at its budget rather than resumed. The secrets its task names are asked for again (`secretsGiven`), since its run file
 *   keeps no value, and one not given ends it `failed`, its run file naming the variable.
 * - **The drain.** A file naming the holder's pid and when it started, and the process that put it (`putDrain`): while it names this
 *   process and its putter runs, the new calls of each session with none in flight wait at their hook, so a restart can wait for the
 *   calls in flight before it signals, and a restart killed before it lifts the drain leaves nothing held.
 * - **The sessions' drain.** The store's drain a person's pause puts (`putSessionDrain`, `core/engine/drain.ts`), which holds the jobs
 *   too: while it stands, the new calls of each session with none in flight wait at their hook, as under the holder's. Read on every
 *   look, never as a transition (`paused`): past its `at` plus its `graceMs` with a call in flight, the session's turn is interrupted
 *   through the SDK and the call it cut kept on its run file (`cut`), the session left answering under its id with its input open; once a
 *   look reads the drain lifted, the session is told the cut (`cutWords`) as words of its own. Held or cut, its sighting says `heldBack`.
 * - **What it keeps.** Its run file, and a capture of the messages a reader reads (denials as they come, the result's statement and
 *   usage); the conversation is Claude Code's own transcript, which is also where a follow's whole events and its cursor come from
 *   (`attached-follow.ts`), the same file `transcript` reads.
 */
import { Context, Effect, Option, Schedule, type Scope } from 'effect';
import fs from 'node:fs';
import { instantNow } from '../../core/engine/now.ts';
import { elapsedMs, purseOf, type Purse } from '../../core/clock.ts';
import { capLeft, capSpent } from '../../core/cap.ts';
import type { Sighting, Usage } from '../../core/index.ts';
import { RunnerError } from '../error.ts';
import { withTokensGiven } from '../mcp-token.ts';
import { secretsGiven, type Secrets } from '../secret-env.ts';
import { sessionTempGone, sessionTempOf } from '../session-temp.ts';
import { claudeHandedOn } from './handed.ts';
import type { RunnerOps, SpawnRequest } from '../seam.ts';
import { readTranscript } from '../transcript.ts';
import { claudeStreamOutput } from '../detached/output.ts';
import { claudeTranscriptEvents, claudeTranscriptFile } from './transcript.ts';
import { carriedOf, lessCarried } from '../detached/carried.ts';
import {
  appendAnswer,
  asksTaken,
  attachedStateOf,
  CARRY_ON,
  cutAsks,
  openAsks,
  crashNote,
  childOf,
  drainsThis,
  everyRun,
  filesOf,
  holderGone,
  isOpen,
  keptRequest,
  readRun,
  thisHolder,
  writeRun,
  type AttachedFacts,
  type AttachedRun,
  foldersOfRun,
  attachedRecordOf,
} from './attached-file.ts';
import {
  cutTurn,
  gone,
  GONE_POLL_MS,
  hear,
  HELD_POLL_MS,
  endScopeOf,
  interruptTurn,
  killGroup,
  startSession,
  toldCut,
  type Held,
  Refusal,
  type Live,
} from './attached-session.ts';
import type { Backend } from '../backend.ts';
import { endScopeIn, inUseIn, scopeLeft } from '../cgroup.ts';
import { removeWhole } from '../forget.ts';
import { groupLeft } from '../detached/left.ts';
import { claudeTakenBack, recordsTaken } from './taken.ts';
import { sessionDrainFile, sessionDrainOf } from '../../core/engine/drain.ts';
import { cutWords } from '../../core/restart.ts';
import { IN_TURN, LET_GO, OPEN } from './attached-machine.ts';
import { pushesOf, type Pushes } from './attached-follow.ts';
import { bridgeOf } from './session-bridge.ts';
import { claudeExecutableOf } from '../mcp-sign-in.ts';

/**
 * The attached sessions of one engine: the runner's verbs, `hold`, which makes this process their holder for a scope, and
 * `following`, how many follow the session `name` here now — what a test reads to see a follower that left free its place.
 */
export type Attached = {
  readonly ops: Pick<
    RunnerOps,
    'spawn' | 'observe' | 'observeFor' | 'stop' | 'logs' | 'inUse' | 'transcript' | 'say' | 'interrupt' | 'follow' | 'answer' | 'release'
  >;
  readonly hold: Effect.Effect<void, never, Scope.Scope>;
  readonly holding: () => boolean;
  readonly has: (name: string) => boolean;
  readonly following: (name: string) => number;
};

/**
 * How long a holder's whole let-go takes at most, in milliseconds: the budget its three waits share, not the bound of each, so the
 * process always ends within it. Whatever waits for a holder to stop — the systemd unit's `TimeoutStopSec`, the restart's wait for
 * the lease — is set above it, and a test reads this number rather than repeat it.
 */
export const LET_GO_MS = 60_000;

/** How often a let-go reads whether what it waits for is over, in milliseconds. */
const LET_GO_EVERY_MS = 50;

/**
 * What share of a let-go's budget the wait for the calls in flight may take at most, the rest kept for the waits after the park:
 * each session ending, and each call held at a hook being let go. A call that ends sooner leaves the whole remainder to them
 * (`leftOf`), so the share is a ceiling on the one wait that can run long, never a floor on the short ones. A holder given `callsShare`
 * (`attachedSessions`) takes that share instead, so a test can cut a call soon and still give the cut session long to end.
 */
const LET_GO_CALLS_SHARE = 0.8;

/**
 * Waits until `over` answers true, read at once and every `LET_GO_EVERY_MS` after, at most `ms`.
 *
 * @returns whether it was over within `ms`
 */
const waitedOut = (over: () => boolean, ms: number) =>
  Effect.repeat(Effect.sync(over), { schedule: Schedule.spaced(LET_GO_EVERY_MS), until: (done) => done }).pipe(
    Effect.timeoutOption(ms),
    Effect.map(Option.isSome),
  );

/**
 * A failure of what `what` says — an ask of a session's this holder sends and does not wait on — recorded as a warning, with its
 * cause, by the program whose services are `context`: what failed is said, never dropped.
 */
const recorded = (context: Context.Context<never>, what: string) => (cause: unknown) =>
  void Effect.runForkWith(context)(Effect.logWarning(`${what}: ${cause instanceof Error ? cause.message : String(cause)}`, cause));

/** What the capture of the session under `name` says, as a job's stream is read. */
const saidBy = (root: string, name: string) => {
  try {
    return claudeStreamOutput(fs.readFileSync(filesOf(root, name).out, 'utf8'));
  } catch {
    return claudeStreamOutput('');
  }
};

/**
 * What a session resuming Claude Code's session `resumeFrom` carries on of its parent's: the totals the latest attached run of that
 * session printed, which the resumed one's own result prints on in its. None found: nothing, and the measure is dropped, never
 * counted twice (`lessCarried`).
 */
const carriedFrom = (root: string, resumeFrom: string) => {
  const parent = [...everyRun(root).values()]
    .filter((r) => r.sessionId === resumeFrom)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  return carriedOf(parent && saidBy(root, parent.name));
};

/**
 * What the attempt of `run` has spent so far, as its capture `told` says it: the last result's running totals, the parent's it
 * carried on taken off (`lessCarried`). What a sighting counts, and what a take-up takes off the cap.
 */
const ownUsage = (told: ReturnType<typeof saidBy>, run: AttachedRun) =>
  (told.usage && run.carried ? lessCarried(told.usage, run.carried, told.ownTokens) : told.usage) satisfies Usage | undefined;

/** The spend cap a run file's request asked for, where it asked one. */
const capOf = (run: AttachedRun) => {
  const cap = (run.request as { config?: { budgetUsd?: unknown } }).config?.budgetUsd;
  return typeof cap === 'number' ? cap : undefined;
};

/**
 * What a holder taking `run` up resumes it with: the request its run file kept, its brief left out and its cap what is left of it
 * (`capLeft`); the run file keeps the whole cap, for the next take-up to count from. Nothing where its attempt has spent its cap.
 */
const resumedRequest = (root: string, run: AttachedRun) => {
  const left = capLeft(capOf(run), ownUsage(saidBy(root, run.name), run)?.costUsd);
  if (capSpent(left)) return undefined;
  const request = run.request as Omit<SpawnRequest, 'brief'>;
  const config = left === undefined ? request.config : { ...request.config, budgetUsd: left };
  return { ...request, ...(config ? { config } : {}), brief: '' };
};

/**
 * A run file's sighting: its state, whether a process still holds the session and which (`held`, `pid`), the code its holder runs
 * (`image`), its bridge, its call in flight, and what its capture says it closed out with, used and was denied (`[]` for nothing, once
 * an `init` line or a result measured it), the Claude Code it runs (`harnessVersion`) and the mode it ran in (`ranIn`).
 *
 * A session a holder still runs (`isOpen`) says whether its process is there, which `decide` reads for a long-lived task alone: held,
 * its idle session is open (`idleOf`); with its holder gone it is one the harness is taking up again (`respawning`), and is not
 * restarted under its feet. A session that has ended says nothing of a process, as it did before.
 */
const sightingOf = (root: string, run: AttachedRun) => {
  const told = saidBy(root, run.name);
  const { denials, usage: _, ownTokens: __, ...said } = told;
  const own = ownUsage(told, run);
  const held = isOpen(run.state) ? !holderGone(run) : undefined;
  return {
    sessionId: run.name,
    state: attachedStateOf(run),
    ...(run.sessionId ? { nativeId: run.sessionId } : {}),
    ...said,
    ...(own ? { usage: own } : {}),
    ...(denials ? { denials } : {}),
    ...(held === undefined ? {} : { held }),
    ...(held === true ? { pid: run.owner } : {}),
    ...(run.image ? { image: run.image } : {}),
    ...bridgeOf(run.bridge),
    ...(run.calling && IN_TURN[run.state] ? { calling: run.calling } : {}),
    ...heldBackOf(run),
    ...(run.limit ? { limit: run.limit } : {}),
    ...(run.error === undefined ? {} : { error: run.error }),
    ...(run.memory ? { memory: run.memory } : {}),
    ...asksOf(root, run),
  } satisfies Sighting;
};

/**
 * What a session's sighting says it is held at, while its holder holds it under a drain: since when a new call waits at its hook and
 * after which call (`hold`), or, cut by the sessions' drain and waiting for its lift, since the cut, after no call.
 */
const heldBackOf = (run: AttachedRun) => {
  if (!IN_TURN[run.state]) return {};
  if (run.hold) return { heldBack: run.hold };
  return run.cut ? { heldBack: { since: run.cut.since } } : {};
};

/**
 * The asks of `run` as a sighting says them, for a session whose task may ask a person (`config.mayAsk`): those still waiting on one
 * (`openAsks`) and those whose call took an answer (`asksTaken`). Nothing at all for a session that may ask nobody, so a sighting says
 * `asks` only where the harness can hold one.
 */
const asksOf = (root: string, run: AttachedRun) => {
  if ((run.request as { config?: { mayAsk?: unknown } }).config?.mayAsk !== true) return {};
  const taken = asksTaken(root, run.name);
  return { asks: openAsks(root, run.name), ...(taken.length ? { asksTaken: taken } : {}) };
};

/** Whether a holder takes `run` up: parked, or at work under a process that is gone, its pid taken by another since included. */
const orphaned = (run: AttachedRun) => LET_GO[run.state] || (OPEN[run.state] && holderGone(run));

/**
 * What a resumed session is told first, by its run file: which call did not finish, where one was in flight when its holder ended or
 * cut it at its bound (`crashNote`), or where the sessions' drain cut it and it was let go before the lift (`cutWords`), else that it
 * was paused between two calls (`CARRY_ON`).
 */
const noteOf = (run: AttachedRun) => (run.calling ? crashNote(run.calling.tool) : run.cut ? cutWords(run.cut.tool) : CARRY_ON);

/**
 * How many calls of `l` are in flight doing work: those of its calls that are not waiting on a person (`Live.asking`). A call held
 * open for a person to answer is not work a let-go waits for — nothing of it will finish until someone answers, and the park cuts it
 * and leaves the answer to be said as words.
 */
const workingIn = (l: Live) => [...(l.calls?.keys() ?? [])].filter((id) => l.asking?.has(id) !== true).length;

/** The sessions of `live` at work with a call in flight. */
const inCallOf = (live: Map<string, Live>) => [...live.values()].filter((l) => workingIn(l) > 0 && IN_TURN[l.run.state]);

/** The tool of the call `l` is in, as a line names it. */
const toolOf = (l: Live) => l.run.calling?.tool ?? 'a tool';

/**
 * Each session of `live` at work, or idle between a long-lived session's turns, written `parked`, its file its holder's last word;
 * the call it was cut in kept as `calling` where `cut`, which is what tells the next holder which call did not finish. Its Claude Code
 * is ended through the SDK, never killed here: a session at work is sent the SDK's `interrupt`, and its input is closed once that is
 * answered, so Claude Code prints the turn it cut as a result and saves its running total as it exits, which the resumed process
 * carries on (`docs/harness.md`). A killed Claude Code saves nothing, and its spend would be lost to the attempt. The run file keeps
 * the process's facts until `ended` takes them off, so a holder that dies before then leaves the next holder what it kills.
 * Uninterruptible as one: a second signal leaves no session neither parked nor running.
 */
const parked = (root: string, live: Map<string, Live>, cut: boolean) =>
  Effect.flatMap(Effect.context(), (context) =>
    Effect.sync(() => {
      for (const l of live.values()) {
        if (!l.abort) continue;
        const kept = cut && workingIn(l) > 0 ? l.run.calling : undefined;
        const working = IN_TURN[l.run.state];
        const { calling: _, hold: __, state: ___, ...rest } = l.run;
        const written = writeRun(root, { ...rest, ...(kept ? { calling: kept } : {}) }, 'let-go');
        if (written === undefined) continue;
        cutAsks(root, l.run.name);
        l.run = written;
        l.letGo = true;
        const ask = working ? l.q?.interrupt : undefined;
        void Promise.resolve()
          .then(() => ask?.call(l.q))
          .catch(recorded(context, `${l.run.name}'s turn was not interrupted as it was parked`))
          .finally(() => l.input?.close());
      }
    }),
  ).pipe(Effect.uninterruptible);

/**
 * What is left of each session `parked` let go, ended: its query aborted, its Claude Code's process group and its scope killed where
 * they outlived the waits (`endScopeOf`), and its run file written without the process's facts, so a let-go never leaves a process
 * behind. The group it kills is the
 * one `childOf` answers, so a pid another process has taken since is left alone, and a run file another holder has taken since is
 * not written. Uninterruptible as one, like the park.
 */
const ended = (root: string, live: Map<string, Live>) =>
  Effect.sync(() => {
    for (const l of live.values()) {
      if (!l.abort || !l.letGo || !LET_GO[l.run.state]) continue;
      l.abort.abort();
      killGroup(childOf(l.run));
      endScopeOf(l.run.cgroup);
      const { childPid: _, childStart: __, cgroup: ___, state: ____, ...rest } = l.run;
      const now = readRun(filesOf(root, l.run.name).run);
      const same = now?.owner === l.run.owner && now.ownerStart === l.run.ownerStart;
      l.run = (same ? writeRun(root, rest, 'released') : undefined) ?? { ...rest, state: l.run.state };
    }
  }).pipe(Effect.uninterruptible);

/**
 * The holder's let-go of the sessions in `live`: it says what it is waiting for, waits for the calls in flight to end, says which
 * session it cut and in what call where they did not, then parks each session at work (`parked`), waits for each Claude Code to print
 * its last result and exit and for each call held at its hook to be let go, and ends whatever is left (`ended`). Its three waits
 * take from one `purse` of `letGoMs` (`purseOf`), the wait for the calls in flight capped at `LET_GO_CALLS_SHARE` of it and the rest
 * spent as they go, so the whole let-go ends within the budget rather than taking their sum: it always returns, and within the
 * bound, so a signal always ends the process and whatever waits for the process — a service unit's stop timeout, a restart's wait for
 * the lease — can be set above one number. `purse` is the caller's so a test can read what each wait was given (`Purse.given`) and
 * show they add up to no more than the budget; `callsShare` is the share of it the calls in flight may take, `LET_GO_CALLS_SHARE` unless
 * the holder was given another.
 * Exported only for the tests that import it.
 * @param root The engine's store root, whose attached sessions' run files are read and written.
 * @param live The sessions this holder runs, by name.
 * @param letGoMs The let-go's whole budget, in ms.
 * @param purse What each of the three waits takes from; a fresh one of `letGoMs` unless a test hands its own.
 * @param callsShare The share of the budget the wait for the calls in flight may take, between 0 and 1.
 */
export const letGoOf = (
  root: string,
  live: Map<string, Live>,
  letGoMs: number,
  purse: Purse = purseOf(letGoMs, instantNow),
  callsShare: number = LET_GO_CALLS_SHARE,
) =>
  Effect.gen(function* () {
    const waited = inCallOf(live);
    if (waited.length)
      yield* Effect.logInfo(
        `letting go of ${live.size} session(s): waiting at most ${letGoMs} ms for ${waited.length} call(s) in flight ` +
          `(${waited.map((l) => `${l.run.name} ${toolOf(l)}`).join(', ')})`,
      );
    const quiet = yield* waitedOut(() => inCallOf(live).length === 0, purse.take(callsShare));
    for (const l of quiet ? [] : inCallOf(live))
      yield* Effect.logWarning(
        `${l.run.name} is cut in its call to ${toolOf(l)}: it did not end within ${letGoMs} ms, and the next holder resumes the ` +
          'session told the call did not finish',
      );
    yield* parked(root, live, !quiet);
    yield* Effect.promise(() => Promise.all([...live.values()].map((l) => l.done))).pipe(Effect.timeoutOption(purse.take()));
    yield* waitedOut(() => ![...live.values()].some((l) => l.waiting), purse.take());
    yield* ended(root, live);
  });

/**
 * What the run file of `run` keeps of its request once it is taken up on `given`: the folders its session runs under and its record is in
 * from now on. A session that ran in the host's folder until now, started before one had a folder of its own, is given its conversation
 * from there, so the host had it resume it (`resumeFrom`), and takes it back as grown.
 */
const requestTakenUp = (run: AttachedRun, given: SpawnRequest) => {
  const { sessionFolder: ran, ...request } = run.request;
  if (given.sessionFolder === undefined) return request;
  const config = { ...(request.config as object | undefined), harnessFolder: given.config?.harnessFolder };
  const resumeFrom = ran === undefined && run.sessionId !== undefined ? { resumeFrom: run.sessionId } : {};
  return { ...request, config, sessionFolder: given.sessionFolder, ...resumeFrom };
};

/**
 * How a holder takes up a session left behind under `root` (*Taken up*): what is left of its Claude Code's process group and of its
 * scope killed (`endScopeOf`), then
 * ended `canceled` where it was stopped, `failed` where it never named its session, `failed` with `limit: 'budget'` where its attempt
 * has spent its cap (`resumedRequest`), `failed` with `error` where a secret its task names is not given now (`secretsGiven`), and else
 * resumed by `start` under the same session id, with what is left of its cap — or
 * ended `failed` where `start` refuses it (a memory limit this host can no longer hold), so the next look does not take it up again. Its
 * servers' tokens and its login's copy are worked out again and refreshed where due (`withTokensGiven`, `handed`), never read off the
 * request it kept, and so is its config folder, made anew with the conversation of the one it ran under (`claudeFolderReady`), or that
 * conversation taken back where no wall holds it any more; a holder that let go meanwhile (`holds`) starts nothing, and leaves the run to
 * the next one.
 */
const adoptIn =
  (
    root: string,
    handed: ReturnType<typeof claudeHandedOn>,
    start: (r: SpawnRequest, run: AttachedFacts, first: string, resume?: string, shows?: boolean, takenUp?: boolean) => void,
    stopped: (run: AttachedRun) => boolean,
    gonePollMs: number,
    holds: () => boolean,
    secrets: Secrets | undefined,
  ) =>
  async (run: AttachedRun) => {
    cutAsks(root, run.name);
    const child = childOf(run);
    killGroup(child);
    endScopeOf(run.cgroup);
    await gone(child, gonePollMs);
    const { childPid: _, childStart: __, calling: ___, ownerStart: ____, cut: _____, hold: ______, cgroup: _______, ...rest } = run;
    const mine: AttachedFacts = { ...rest, ...thisHolder() };
    const resumed = resumedRequest(root, run);
    const asked = resumed && secretsGiven(secrets, resumed);
    const given = asked?.kind === 'given' ? await handed(await withTokensGiven(root, asked.request)) : undefined;
    if (stopped(run) || !run.sessionId) return void writeRun(root, mine, stopped(run) ? 'canceled' : 'failed');
    if (asked?.kind === 'refused') return void writeRun(root, { ...mine, error: asked.message }, 'failed');
    if (given === undefined) return void writeRun(root, { ...mine, limit: 'budget' }, 'failed');
    if (!holds()) return;
    const left = attachedRecordOf(run);
    if (given.sessionFolder === undefined && left !== undefined) recordsTaken(left);
    try {
      start(given, { ...mine, request: requestTakenUp(run, given) }, noteOf(run), run.sessionId, false, true);
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      writeRun(root, mine, 'failed');
    }
  };

/**
 * Drops `placeholder`, which stood for an orphan while it was taken up, where the taking up ended with no session started in its place
 * — the run stopped, never named its session, spent its cap, or was refused — so the next look reads the run's file as it was written,
 * and holds no entry with no session behind it.
 */
const leftUnheld = (live: Map<string, Live>, placeholder: Live) => {
  if (live.get(placeholder.run.name) === placeholder) live.delete(placeholder.run.name);
};

/**
 * The interrupt file of `run`, which the holder runs as `at`, read on a look: dropped where its turn has ended, else its turn ended
 * through the SDK (`interruptTurn`) and the file dropped once that was sent. A send that failed is `record`ed, and asked again on the
 * next look, the file left.
 */
const interruptAsked = (root: string, at: Live | undefined, run: AttachedRun, record: (cause: unknown) => void) => {
  const file = filesOf(root, run.name).interrupt;
  if (at === undefined || !fs.existsSync(file)) return;
  if (!IN_TURN[run.state]) return fs.rmSync(file, { force: true });
  void interruptTurn(at)
    .then((sent) => void (sent && fs.rmSync(file, { force: true })))
    .catch(record);
};

/**
 * The secrets' values taken out of the run files of the sessions under `root` that have ended, which nothing else writes again: those
 * written by a runtime that knew `config.secretEnv` and whose `writeRun` did not leave the values out. Each is written again as it stands
 * (`noted`). An open session's is written as it is taken up. A write that fails is said, and the next holder clears it. Once every
 * store in use has been held once since, nothing is left to clear and this goes.
 */
const endedCleared = (root: string) =>
  Effect.suspend(() =>
    Effect.forEach(
      [...everyRun(root).values()].filter((run) => !isOpen(run.state) && 'secretEnv' in run.request),
      (run) =>
        Effect.try({ try: () => writeRun(root, run, 'noted'), catch: failed('hold') }).pipe(
          Effect.catch((e) => Effect.logWarning(`${run.name}'s run file still holds a secret's value: ${e.message}`)),
        ),
      { discard: true },
    ),
  );

/**
 * The bounds a test shortens, the harness's bin, the names let through and the engine's secrets, on top of the backend
 * (`attachedSessions`'s `options`).
 */
type HolderBounds = {
  letGoMs?: number;
  callsShare?: number;
  holdPollMs?: number;
  gonePollMs?: number;
  memoryBeatMs?: number;
  harnessBin?: string;
  inherits?: readonly string[] | undefined;
  secrets?: Secrets | undefined;
};

/**
 * The attached sessions under `root`: `executable` the Claude Code they run (a test's stand-in), else the one `claudeExecutableOf` finds
 * at each session's start, `options.harnessBin` first, so a Claude Code activated after the holder started is run by the next session;
 * a session under a memory limit runs in a scope made by `options.backend` (the host's, in the user manager's own slice, where absent).
 *
 * A session's interrupt file is read on every look, never as a transition: another process's ask survives a restart of the holder,
 * and an ask that landed after its turn ended is dropped there, never kept for the next turn. `options` are its let-go's bound,
 * `letGoMs`, and the share of it the calls in flight may take, `callsShare` (`letGoOf`), and how often a call held at its hook and a
 * take-up's wait for a process to be gone read again, `holdPollMs` and `gonePollMs`, the shipped polls where none is given, and how
 * often a limited session's memory is read where no message has (`memoryBeatMs`, the worker's beat where none is given).
 * @param root The engine's store root, under which each session's files are kept.
 * @param executable The Claude Code every session runs, a test's stand-in; absent, each session's start finds its own.
 * @param options The let-go's bound and share, the polls, the harness's bin and the backend, each its default
 *   where absent, `inherits`, the names of the engine's environment let through to every session, and `secrets`, what a session
 *   taken up is given its task's secrets by.
 */
export const attachedSessions = (root: string, executable?: string, options: HolderBounds & { backend?: Backend } = {}) => {
  const live = new Map<string, Live>();
  const { letGoMs = LET_GO_MS, callsShare = LET_GO_CALLS_SHARE, holdPollMs = HELD_POLL_MS, gonePollMs = GONE_POLL_MS } = options;
  let holding = false;
  let draining = false;
  let context: Context.Context<never> = Context.empty();
  const sessionsDrain = () => sessionDrainOf(sessionDrainFile(root));
  const held: Held = (l) => (draining || drainsThis(root) || sessionsDrain() !== null) && l.calls.size === 0;
  const pushes = pushesOf({ root, holds: (name) => live.has(name) });
  const given = { held, holdPollMs, backend: options.backend, memoryBeatMs: options.memoryBeatMs, inherits: options.inherits };
  const start = (r: SpawnRequest, run: AttachedFacts, first: string, resume?: string, shows = false, takenUp = false) => {
    const found = claudeExecutableOf(executable, options.harnessBin);
    const how = { ...given, ...(found ? { executable: found } : {}), ...(resume ? { resume } : {}), shows, takenUp };
    live.set(run.name, startSession(root, r, run, first, { ...how, pushed: (m) => pushes.push(run.name, m) }));
  };

  const stopped = (run: AttachedRun) => fs.existsSync(filesOf(root, run.name).stop);

  const handed = claudeHandedOn(options.backend, { root, executable, harnessBin: options.harnessBin, inherits: options.inherits });
  const adopt = adoptIn(root, handed, start, stopped, gonePollMs, () => holding && !draining, options.secrets);

  const paused = (at: Live) => {
    if (!at.abort || at.letGo) return;
    const drain = sessionsDrain();
    if (drain === null) return toldCut(root, at);
    if (at.run.cut || !IN_TURN[at.run.state] || workingIn(at) === 0) return;
    if (elapsedMs({ at: Date.parse(drain.at) }, instantNow()) < drain.graceMs) return;
    void cutTurn(root, at, toolOf(at)).catch(recorded(context, `${at.run.name}'s call was not cut past its drain's grace`));
  };

  const looked = (run: AttachedRun) => {
    const at = live.get(run.name);
    if (!holding) return run satisfies AttachedRun;
    if (at?.abort && stopped(run) && isOpen(at.run.state)) at.abort.abort();
    interruptAsked(root, at, run, recorded(context, `${run.name}'s turn was not interrupted as asked; the next look asks again`));
    if (at) paused(at);
    if (at?.input) hear(root, at);
    if (!at && orphaned(run)) {
      const placeholder = { run, letGo: true } as Live;
      live.set(run.name, placeholder);
      placeholder.done = adopt(run)
        .then(() => leftUnheld(live, placeholder))
        .catch((cause: unknown) => {
          live.delete(run.name);
          recorded(context, `${run.name} was not taken up; the next look takes it up again`)(cause);
        });
    }
    return run satisfies AttachedRun;
  };

  const runs = (names?: readonly string[]) => {
    const found = names
      ? new Map(names.flatMap((n) => [readRun(filesOf(root, n).run) ?? []].flat().map((r) => [n, r] as const)))
      : everyRun(root);
    return new Map([...found].map(([name, run]) => [name, sightingOf(root, looked(run))])) satisfies Map<string, Sighting>;
  };

  const letGo = Effect.gen(function* () {
    draining = true;
    yield* letGoOf(root, live, letGoMs, purseOf(letGoMs, instantNow), callsShare);
    live.clear();
    holding = false;
    draining = false;
  });

  return {
    hold: Effect.acquireRelease(
      Effect.flatMap(Effect.andThen(endedCleared(root), Effect.context()), (held) =>
        Effect.sync(() => {
          context = held;
          holding = true;
        }),
      ),
      () => letGo,
    ),
    holding: () => holding,
    has: (name) => fs.existsSync(filesOf(root, name).run),
    following: pushes.following,
    ops: { ...opsOf(root, live, start, runs, pushes), release: releaseOn(root) },
  } satisfies Attached as Attached;
};

/**
 * `answer` over the sessions under `root`: the person's answers written beside the session (`appendAnswer`), where its held call reads
 * them. Refused for a session no holder runs, and for an ask it does not hold open — one already answered included — and a refusal
 * is what it is thrown as (`Refusal`, carried out as `refused: true`): nothing of it will change by asking again, and the verb above
 * tells a refusal from a send that may yet pass by that mark alone (`answerVerbOf`, `AnswerRefused` against `AnswerUnsent`).
 */
const answerOn = (root: string) =>
  ((session, given) =>
    Effect.try({
      try: () => {
        const run = readRun(filesOf(root, session.name).run);
        if (run === undefined || !isOpen(run.state))
          throw new Refusal(
            `\`${session.name}\` is ${run ? run.state : 'not an attached session'}, so no call of it is waiting on a person.`,
          );
        if (!openAsks(root, session.name).some((ask) => ask.id === given.id))
          throw new Refusal(`\`${session.name}\` has no ask \`${given.id}\` waiting on a person: read its asks again (\`ae ls\`).`);
        appendAnswer(root, session.name, { id: given.id, at: new Date().toISOString(), answers: given.answers });
      },
      catch: failed('answer'),
    })) satisfies NonNullable<RunnerOps['answer']>;

/** Why a verb failed, as the runner's error, a `Refusal` of it carried out as the refusal it is. */
const failed = (verb: string) => (cause: unknown) =>
  new RunnerError({
    verb,
    message: `claude: ${cause instanceof Error ? cause.message : String(cause)}`,
    ...(cause instanceof Refusal ? { refused: true } : {}),
  });

/**
 * The holder's `release`: of a session that has ended (not `isOpen`), what is left in its scope (`scopeLeft`) killed, failing while it
 * held anything, so the engine asks again on its next pass and lets the session go once its scope is empty. Then nothing of the session
 * runs, its process group read too where it left a conversation or a temp folder: that folder is removed (`session-temp.ts`), and the
 * conversation taken back (`claudeTakenBack`).
 */
const releaseOn = (root: string) =>
  ((session) =>
    Effect.try({
      try: () => {
        const run = readRun(filesOf(root, session.sessionId).run);
        if (run === undefined || isOpen(run.state)) return undefined;
        const left = scopeLeft(run.cgroup);
        const record = attachedRecordOf(run);
        const group =
          (record !== undefined || fs.existsSync(sessionTempOf(root, run.name))) && run.childPid !== undefined
            ? groupLeft({ pid: run.childPid, ...(run.childStart === undefined ? {} : { start: run.childStart }) })
            : undefined;
        if (left === undefined && group === undefined) {
          sessionTempGone(root, run.name);
          return record;
        }
        killGroup(group);
        if (left === undefined)
          throw new Error(
            `\`${run.name}\` has ended, and its Claude Code's process group ${group} still held a process: it was killed, and the next pass asks again until it is empty.`,
          );
        endScopeIn(left.folder, 'SIGKILL');
        throw new Error(
          `\`${run.name}\` has ended, and its scope ${left.folder} still held pids ${left.pids.join(', ')}: they were killed, and the next` +
            ` pass asks again until it is empty. A process that outlives SIGKILL is stuck in the kernel: \`ps -o pid,stat,cmd -p ${left.pids.join(',')}\` names it.`,
        );
      },
      catch: failed('release'),
    }).pipe(Effect.flatMap((record) => claudeTakenBack('release', session.sessionId, record)))) satisfies NonNullable<RunnerOps['release']>;

/**
 * The holder's `transcript`: read by the session's name, as its run file says its Claude Code's id and its folders, or by that id, its
 * folders read off the run file of `name` where the caller gives it.
 */
const transcriptOn = (root: string) =>
  ((sessionId, after, name) =>
    Effect.tryPromise({
      try: () => {
        const asked = readRun(filesOf(root, sessionId).run);
        const held = asked ?? (name === undefined ? undefined : readRun(filesOf(root, name).run));
        const id = asked === undefined && held !== undefined ? sessionId : held?.sessionId;
        return readTranscript(id ? claudeTranscriptFile(id, foldersOfRun(held)) : undefined, after, claudeTranscriptEvents);
      },
      catch: failed('transcript'),
    })) satisfies NonNullable<RunnerOps['transcript']>;

/**
 * The refusal of an interrupt of session `name`, which is not answering: there is no turn to end.
 * @param name The session's name.
 * @param run Its run file as read, or undefined where it is no attached session.
 */
const noTurnToEnd = (name: string, run: AttachedRun | undefined) =>
  new Error(`\`${name}\` is ${run ? run.state : 'not an attached session'}, so it has no turn to end. Interrupt it while it answers.`);

/**
 * The runner's verbs over the sessions under `root`: `live`, those at work in this process, and `start`, how one is started. A name is
 * the engine's (`ae/<task>/<n>`), and every verb reads the session's run file, so another process reads and stops what the holder runs.
 * `follow` is answered from `pushes`, the fan-out the holder's own message loop feeds: a session this process does not hold is
 * followed by no one here, and is read through `transcript`. Its `release` is `releaseOn`'s.
 */
const opsOf = (
  root: string,
  live: Map<string, Live>,
  start: (r: SpawnRequest, run: AttachedFacts, first: string, resume?: string, shows?: boolean) => void,
  runs: (names?: readonly string[]) => Map<string, Sighting>,
  pushes: Pushes,
) =>
  ({
    spawn: (r) =>
      Effect.try({
        try: () => {
          const { own, ...files } = filesOf(root, r.name);
          for (const f of Object.values(files)) fs.rmSync(f, { force: true });
          removeWhole(own);
          const run: AttachedFacts = {
            name: r.name,
            ...thisHolder(),
            startedAt: new Date().toISOString(),
            ...(r.resumeFrom ? { carried: carriedFrom(root, r.resumeFrom) } : {}),
            request: keptRequest(r),
          };
          start(r, run, r.brief, r.resumeFrom, r.resumeFrom === undefined);
        },
        catch: failed('spawn'),
      }),
    observe: Effect.sync(() => runs()),
    observeFor: (expected) => Effect.sync(() => ({ seen: runs(expected.map((e) => e.name)), unread: new Set<string>() })),
    stop: (name) =>
      Effect.try({
        try: () => {
          fs.writeFileSync(filesOf(root, name).stop, String(process.pid));
          live.get(name)?.abort?.abort();
        },
        catch: failed('stop'),
      }),
    logs: (name) =>
      Effect.try({
        try: () => {
          const run = readRun(filesOf(root, name).run);
          return `${run?.state ?? 'unknown'}${run?.sessionId ? ` ${run.sessionId}` : ''}${run?.calling ? `, calling ${run.calling.tool}` : ''}`;
        },
        catch: failed('logs'),
      }),
    inUse: (name) => Effect.sync(() => inUseIn(readRun(filesOf(root, name).run)?.cgroup)),
    transcript: transcriptOn(root),
    interrupt: (session) =>
      Effect.tryPromise({
        try: async () => {
          const { run: file, interrupt } = filesOf(root, session.name);
          const run = readRun(file);
          if (run === undefined || !IN_TURN[run.state]) throw noTurnToEnd(session.name, run);
          fs.writeFileSync(interrupt, String(process.pid));
          if (await interruptTurn(live.get(session.name))) fs.rmSync(interrupt, { force: true });
        },
        catch: failed('interrupt'),
      }),
    follow: (name) => pushes.follow(name),
    answer: answerOn(root),
    say: (session, text) =>
      Effect.try({
        try: () => {
          const { run: file, say } = filesOf(root, session.name);
          const run = readRun(file);
          if (run === undefined || !isOpen(run.state))
            throw new Error(`\`${session.name}\` is ${run ? run.state : 'not an attached session'}, so nothing said to it would be heard.`);
          fs.appendFileSync(say, `${JSON.stringify({ text })}\n`);
          const at = live.get(session.name);
          if (at?.input) hear(root, at);
        },
        catch: failed('say'),
      }),
  }) satisfies Omit<Attached['ops'], 'release'>;
