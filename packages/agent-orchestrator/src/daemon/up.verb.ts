/**
 * The daemon's loop, one for its two kinds: the api's process, which serves the board as it ticks, and `nemia up`, which only ticks. `up`
 * takes the store's lease in its scope and lets it go as the scope closes; `holdUrl` writes into the lease where the api serves; and
 * `runMain` runs either as the process's command, a signal letting go of the lease before the process exits.
 *
 * Its loops wake on the writes of the process they run in (`StoreWrites`, which the keyspace and the chat publish to) and keep their timer
 * as backstop (`paced`): a write the api's handlers make wakes them at once, and a write another process makes is read at the backstop.
 * The teardown wakes when a run ends, on a hub of its own that the run controller publishes to.
 */
import { Cause, Deferred, Effect, Exit, Fiber, Metric, PubSub, type Scope } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { pathLedByTools, StoreRoot, toolsBinDir, toolsDir } from '../config/root.store.ts';
import { type Settings, StoreConfig } from '../config/config.store.ts';
import { PlaceService } from '../place/place.store.ts';
import type { PlaceDeclared } from '../place/place.ts';
import { NeedsMemory, needsMemo } from '../needs/needs.verb.ts';
import type { Readiness } from 'objects';
import { needs, readied } from '../needs/sweep.verb.ts';
import type { ListedModel } from 'agent-runtime/vocabulary';
import { recordModels } from '../harness/models.store.ts';
import { modelsHarnesses, over, quotaHarnesses, scopeRefusal, type Engine, type HarnessQuota } from '../runtime-client.ts';
import { queueLine } from '../inbox/index.ts';
import { scheduleLine } from '../factory/schedule/schedule.ts';
import { addPass, summaryDue, summaryLine, type Interval, type Reading } from '../meter/index.ts';
import { PASS_SERIES } from '../meter/meter.verb.ts';
import { seriesBorn } from '../telemetry/telemetry.store.ts';
import { heldLines, pausedWords, RESUMED } from '../pause/pause.ts';
import { bareWarning } from '../wall/wall.ts';
import { wallOf } from '../wall/read.verb.ts';
import { refusalLines, type Pass } from '../tick/tick.verb.ts';
import { freshWorkingSet, workingSetGiven } from '../tick/working-set.verb.ts';
import { runController } from '../controller/run.verb.ts';
import { beat, ceilings, heldServes, heldUrl, passed, releaseStore, stillHeld, takeStore, type TakenStore } from './daemon.store.ts';
import { Conflict, Invalid } from '../refusal/refusal.ts';
import { takenFromLine, type HolderKind } from './daemon.ts';
import { subscriptionController } from '../controller/subscription.verb.ts';
import { DAEMON_STARTED, startedLine } from '../feed/index.ts';
import { emitDaemonStarted, FEED_FOLLOW_BEATS, FEED_FOLLOW_LINES, FEED_FOLLOW_READS } from '../feed/feed.verb.ts';
import { nemiaController } from '../controller/nemia.verb.ts';
import { outdatedNow } from '../nemia/her-state.verb.ts';
import { programController } from '../controller/program.verb.ts';
import { factoryController } from '../controller/factory.verb.ts';
import { teardown } from '../teardown/teardown.verb.ts';
import { clones } from '../factory/clones/clones.verb.ts';
import { serverPackages } from '../factory/local-servers/keep.verb.ts';
import { outsideEditSweep } from '../audit/outside-edit.verb.ts';
import { compaction, definitionSweep } from '../keyspace/compact.verb.ts';
import { keyspacesClosed } from '../keyspace/keyspace.store.ts';
import { journalsMoved } from '../task-events/task-events.store.ts';
import { proposalKeyspace } from '../proposal/proposal.store.ts';
import { disk } from '../disk/disk.verb.ts';
import type { DiskReading } from '../disk/disk.ts';
import { leaseRelease } from '../release/index.ts';
import { runningRelease } from '../release/version.verb.ts';
import { factoryDeletionSweep } from '../factory/deletion/deletion.verb.ts';
import { frozenSweep } from '../frozen/sweep.verb.ts';
import { productSweep } from '../store-files/products.verb.ts';
import { outputSweep } from '../engine-output/sweep.verb.ts';
import { tokenSweep } from '../token/sweep.verb.ts';
import { ownTasksSweep } from '../forget/own/sweep.verb.ts';
import { retain } from '../retention/retention.verb.ts';
import { journalPacking } from '../task-events/pack.verb.ts';
import { raiseStoreFloor } from '../release/archive.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { skillListsWritten } from '../skills/skill-list.verb.ts';
import { credentialKept } from '../token/token.store.ts';
import { releaseCheck } from '../release/check.verb.ts';
import { upgradeCarries, type Running } from '../release/index.ts';
import { adoptBundled, atPin, harnessesHeld, pinnedHarnesses, releaseTrees } from '../release/carry.store.ts';
import { startFix, FIX_DEADLINE_SECONDS } from '../needs/fix.verb.ts';
import { fixRecords } from '../needs/fix.store.ts';
import { eventLoopWatched, EVENT_LOOP_DELAY } from '../telemetry/event-loop.store.ts';
import { memoryWatched } from '../telemetry/memory.store.ts';

/**
 * How the daemon asks a harness for its quota: the engine's `quota` unless the process hands it another. The api hands it the ask its
 * board reads through (`QuotaAsker`), so the board and the daemon share one keep, one backoff and one ask in flight.
 */
export type QuotaAsk = (harness: string) => Effect.Effect<HarnessQuota, unknown>;

/**
 * What `up` runs with: the beat of its lease, `every` ms (it paces no pass: the run controller's wakes do); the repository a queued card
 * that names none starts on, and the folder the lease names
 * (`repo`); the kind of daemon it is (`holder`); the calling process's own series a collector reads by their increase, born at zero
 * with the daemon's (`series`, `DAEMON_SERIES`); what to do once the lease is taken and before the first pass, in the lease's scope
 * (`onTaken` — where the api serves, and `nemia up` says what it holds); how a harness's quota is asked (`quota`, `QuotaAsk`), the
 * engine's own unless given; how a harness's models are asked (`models`, `ModelsAsk`), the engine's own unless
 * given; and how this host is asked whether it holds a memory limit (`scope`, the runtime's `scopeRefusal` unless given).
 */
export type UpOptions = {
  every: number;
  repo: string;
  holder: HolderKind;
  series?: ReadonlyArray<Metric.Metric<never, unknown>>;
  onTaken?: (taken: TakenStore) => Effect.Effect<void, unknown, Scope.Scope>;
  quota?: QuotaAsk;
  models?: ModelsAsk;
  scope?: (parent?: string) => string | undefined;
};

/**
 * The daemon's own series a collector reads by their increase, born at zero once it holds the store (`seriesBorn`): the pass's
 * (`PASS_SERIES`), the feed's live readers' beats, reads and lines, and its event loop's delay (`EVENT_LOOP_DELAY`).
 */
export const DAEMON_SERIES = [...PASS_SERIES, FEED_FOLLOW_BEATS, FEED_FOLLOW_READS, FEED_FOLLOW_LINES, EVENT_LOOP_DELAY] as const;

/** How often the daemon asks each harness for its quota: the series keep it over time. */
const QUOTA_EVERY_MS = 600_000;

/** How often the daemon asks each harness which models it lists, and records the answer. */
const MODELS_EVERY_MS = 3_600_000;

/** How a harness's models are asked: the engine's `models`, an effect that fails where the harness could not be asked. */
export type ModelsAsk = (harness: string) => Effect.Effect<readonly ListedModel[] | undefined, unknown>;

/**
 * Each harness's models (`modelsHarnesses`) asked through `ask` and recorded in the store at
 * `home` (`recordModels`) at `at`: a harness that answers a list replaces its own record whole; one that fails, dies or lists none leaves
 * the record as it was, so a failed ask never forgets what the harness last said.
 * @param ask How a harness is asked: the engine's `models`.
 * @param home The store's home folder, whose `models.json` the daemon alone writes.
 * @param at When the asks are made, as an ISO time.
 * @param names The harnesses to ask.
 */
export const askedModels = Effect.fn('askedModels')(function* (
  ask: ModelsAsk,
  home: string,
  at: string,
  names: readonly string[] = modelsHarnesses(),
) {
  for (const name of names) {
    const listed = yield* Effect.suspend(() => ask(name)).pipe(
      Effect.catch(() => Effect.succeed(undefined)),
      Effect.catchDefect(() => Effect.succeed(undefined)),
    );
    if (listed === undefined) continue;
    yield* Effect.try({ try: () => recordModels(home, name, listed, at), catch: (err) => err }).pipe(Effect.catch(() => Effect.void));
  }
});

/**
 * `askedModels` of every harness at once and every `MODELS_EVERY_MS` after, for as long as its scope lasts.
 * @param ask How a harness is asked: the engine's `models`.
 * @param home The store's home folder, whose `models.json` the daemon alone writes.
 */
const modelsAskedEvery = (ask: ModelsAsk, home: string) =>
  Effect.forever(
    Effect.suspend(() => askedModels(ask, home, new Date().toISOString())).pipe(Effect.andThen(Effect.sleep(MODELS_EVERY_MS))),
  );

/**
 * The quota's gauges, set at each good reading by harness and window (`five_hour`, `seven_day`, …, as the harness names them): the
 * percent of the window used (`quota.used`) and when it resets, in seconds since the epoch (`quota.resets_at`, set only where the harness
 * gave a time). An answer with no windows sets neither, and each keeps the reading before it. A process holds none until its first good
 * reading, so a daemon started again leaves a gap until it has asked.
 */
const QUOTA_METRICS = {
  used: Metric.gauge('quota.used', { description: "the percent of a harness's quota window used, at its last good reading" }),
  resetsAt: Metric.gauge('quota.resets_at', {
    description: "when a harness's quota window resets, in seconds since the epoch, at its last good reading",
  }),
} as const;

/** Each window of `q` into the quota's gauges (`QUOTA_METRICS`) for `harness`; nothing when it reports no windows. */
const quotaRecorded = (harness: string, q: HarnessQuota) =>
  q.kind !== 'windows'
    ? Effect.void
    : Effect.forEach(
        q.limits,
        ({ key: window, usedPercentage, resetsAt }) => {
          const at = resetsAt === null ? NaN : Date.parse(resetsAt);
          return Effect.andThen(
            Metric.update(Metric.withAttributes(QUOTA_METRICS.used, { harness, window }), usedPercentage),
            Number.isFinite(at)
              ? Metric.update(Metric.withAttributes(QUOTA_METRICS.resetsAt, { harness, window }), at / 1000)
              : Effect.void,
          );
        },
        { discard: true },
      );

/** The percent of each window `q` reports used, or none when it reports no windows. */
const usedOf = (q: HarnessQuota) => (q.kind === 'windows' ? Object.fromEntries(q.limits.map((l) => [l.key, l.usedPercentage])) : undefined);

/**
 * Each harness's quota (`quotaHarnesses`) asked through `ask` — the engine's `quota` of `e` unless given — over `last`: one that answers
 * its windows replaces its own reading, the percent of each window used, and sets the quota's gauges (`QUOTA_METRICS`); one that refuses,
 * fails, dies or answers no windows leaves its last, and sets none. Windows are recorded whatever reading they are of: a harness's answer
 * to an ask, or the newest its sessions heard, which the ask handed down (`UpOptions.quota`) answers once per hearing, so the gauges keep
 * a hearing until the next as they keep an answer until the next ask.
 */
export const askedQuota = Effect.fn('askedQuota')(function* (
  e: Engine,
  last: Reading,
  names: readonly string[] = quotaHarnesses(),
  ask: QuotaAsk = (name) => e.quota(name),
) {
  const next = { ...last };
  for (const name of names) {
    const answer = yield* Effect.suspend(() => ask(name)).pipe(
      Effect.catch(() => Effect.succeed(undefined)),
      Effect.catchDefect(() => Effect.succeed(undefined)),
    );
    const used = answer && usedOf(answer);
    if (!used) continue;
    next[name] = used;
    yield* quotaRecorded(name, answer);
  }
  return next;
});

/** A line the daemon says of a pass: its words, a warning when `warn`, and the run and the steps it is about, where it is about one. */
export type PassLine = { text: string; warn?: true; run?: string; step?: string };

/**
 * What the daemon has said while it lasts, so it says each failure once: a queued card's start (`said`), the feed's (`feedSaid`), a move
 * the lifecycle refused (`refusedSaid`), a journal left out (`unreadableSaid`), a harness the pass could not read (`unobservedSaid`),
 * what a pass forgot of removed runs or what refused it (`forgettingSaid`); the store's pause (`pauseSaid`), said once put, on each
 * change of its words and once resumed; and the passes its next summary counts (`interval`).
 */
export type UpSaid = {
  said: string | undefined;
  pauseSaid: string | undefined;
  feedSaid: string | undefined;
  refusedSaid: ReadonlySet<string>;
  unreadableSaid: ReadonlySet<string>;
  unobservedSaid: ReadonlySet<string>;
  forgettingSaid: ReadonlySet<string>;
  interval: Interval | undefined;
};

/** What a daemon has said when it starts: nothing. */
export const NOTHING_SAID: UpSaid = {
  said: undefined,
  pauseSaid: undefined,
  feedSaid: undefined,
  refusedSaid: new Set(),
  unreadableSaid: new Set(),
  unobservedSaid: new Set(),
  forgettingSaid: new Set(),
  interval: undefined,
};

/** The queued card's line, unless it is the failure said last; answers with the failure it says now, if any. */
function queueSaid(queue: NonNullable<Pass['queue']>, said: string | undefined) {
  const failure = 'failed' in queue ? `${queue.card}  ${queue.on ?? ''}  ${queue.failed}` : undefined;
  const named = 'run' in queue ? { run: queue.run } : {};
  const lines = failure === undefined || failure !== said ? [{ text: queueLine(queue), ...named }] : [];
  return { lines, said: failure };
}

/**
 * The scheduled start's line, about its run when it started one; none for a failure the schedule's try already held (`again`), which
 * was said when it was first kept.
 */
const scheduleSaid = (scheduled: Pass['scheduled']) =>
  !scheduled || ('failed' in scheduled && scheduled.again)
    ? []
    : [{ text: scheduleLine(scheduled), ...('run' in scheduled ? { run: scheduled.run } : { warn: true as const }) }];

/**
 * What a pass did to each run, about that run: its notes, then the steps it filed, tried again, rounded again and is checking, a line for
 * each step, annotated with it.
 */
function advancedLines(advanced: Pass['runs']) {
  return advanced.flatMap((r) => {
    const run = r.run.id;
    const steps = (verb: string, names: readonly string[]) => names.map((name) => ({ text: `${run}  ${verb} ${name}`, run, step: name }));
    return [
      ...r.notes.map((note) => ({ text: `${run}  ${note}`, run })),
      ...steps('filed', r.filed),
      ...steps('tried again', r.tried),
      ...steps('round again', r.looped),
      ...steps('checking', r.checked),
    ];
  });
}

/**
 * The store's pause (`pausedWords`) and each check it holds back (`heldLines`), once when it
 * is put, again each time their words change — Pausing with fewer finishing, then Paused, a check held — and once when it is resumed:
 * the lines said now, and the words to compare the next pass's with.
 * @param pause The store's pause as the pass read it, or undefined where the store is not paused.
 * @param said The pause's words said last, or undefined where none were (the store not paused).
 */
export function pauseSaid(pause: Pass['pause'], said: string | undefined) {
  const lines = pause ? [pausedWords(pause) ?? '', ...heldLines(pause)] : [RESUMED];
  const now = pause ? lines.join('\n') : undefined;
  return { lines: now !== said ? lines : [], said: now };
}

/** A warning for each of `whys` not in `said`, in `words`: what a pass says once while it lasts. */
const warnedOnce = (whys: readonly string[] | undefined, said: ReadonlySet<string>, words: (why: string) => string) =>
  (whys ?? []).filter((why) => !said.has(why)).map((why) => ({ text: words(why), warn: true })) satisfies PassLine[];

/**
 * One pass's lines, going by what the daemon has said (`was`), not by the store, at `now`: the pause, the summary when one is due, the
 * feed's failure, the moves refused, the journals left out and the harnesses not read each once, the queued card, the scheduled start,
 * and what it did to each run. Answers with them and what has been said once they are.
 * @param pass What the pass did and read.
 * @param was What the daemon has said before this pass.
 * @param now The time of the pass, in epoch milliseconds.
 */
export function passSaid(pass: Pass, was: UpSaid, now: number) {
  const { runs: advanced, queue, feedError, cost, refused, unreadable, unobserved, forgetting } = pass;
  const paused = pauseSaid(pass.pause, was.pauseSaid);
  const lines: PassLine[] = paused.lines.map((text) => ({ text }));
  let interval = was.interval;
  if (cost) interval = addPass(interval, cost, now);
  if (interval !== undefined && summaryDue(interval, now)) {
    lines.push({ text: summaryLine(interval, now) });
    interval = undefined;
  }
  if (feedError && feedError !== was.feedSaid) lines.push({ text: feedError, warn: true });
  const stalled = refusalLines(refused ?? [], was.refusedSaid);
  lines.push(...stalled.lines.map((text) => ({ text })));
  lines.push(...warnedOnce(unreadable, was.unreadableSaid, (why) => `left out: ${why}`));
  lines.push(...warnedOnce(unobserved, was.unobservedSaid, (why) => `a harness could not be read: ${why}`));
  for (const line of forgetting ?? []) if (!was.forgettingSaid.has(line.text)) lines.push(line);
  const queued = queue ? queueSaid(queue, was.said) : { lines: [], said: was.said };
  lines.push(...queued.lines, ...scheduleSaid(pass.scheduled), ...advancedLines(advanced));
  const said = { said: queued.said, pauseSaid: paused.said, feedSaid: feedError, refusedSaid: stalled.said, interval };
  const failures = { unreadableSaid: new Set(unreadable), unobservedSaid: new Set(unobserved) };
  return { lines, said: { ...said, ...failures, forgettingSaid: new Set(forgetting?.map((l) => l.text)) } };
}

/** Logs `line`, Info or Warn, annotated with the run and the steps it is about. */
const sayLine = (line: PassLine) =>
  (line.warn ? Effect.logWarning(line.text) : Effect.logInfo(line.text)).pipe(
    Effect.annotateLogs({ ...(line.run ? { run: line.run } : {}), ...(line.step ? { step: line.step } : {}) }),
  );

/** Logs what a pass has to say (`passSaid`) after what was said before it, `was`; answers with what has been said once it has. */
export const logPass = Effect.fn('logPass')(function* (pass: Pass, was: UpSaid) {
  const { lines, said } = passSaid(pass, was, Date.now());
  yield* Effect.forEach(lines, sayLine, { discard: true });
  return said;
});

/**
 * Warns that sessions run with no wall (`bareWarning`) where they do, once at the daemon's first pass and again each time its words
 * change, and says once that they no longer do. Answers what stands said.
 * @param e The engine the daemon runs its sessions on.
 * @param home The store's root.
 * @param was The warning said last, or undefined where none stands.
 */
const bareLogged = Effect.fnUntraced(function* (e: Engine, home: string, was: string | undefined) {
  const now = bareWarning(yield* wallOf(e, home));
  if (now === was) return now;
  yield* now === undefined ? Effect.logInfo('no session runs with no wall any more') : Effect.logWarning(now);
  return now;
});

/**
 * The feed's line that this daemon has taken the store, saying how the one before it ended (`startedLine`); a line it could not write is
 * a warning, never a failed start.
 */
const saidStarted = ({ held, replaced }: TakenStore) =>
  emitDaemonStarted(startedLine(held.pid, replaced, new Date().toISOString(), Date.now())).pipe(
    Effect.catchCause((cause) => Effect.logWarning(`the feed's ${DAEMON_STARTED} line was not written: ${Cause.pretty(cause)}`)),
  );

/**
 * Why a daemon may not start under the memory limit its environment sets (`WF_MEMORY_LIMIT`): this host cannot hold one, in the words of
 * `scope` — the runtime's probe of a scope of systemd's user manager in `WF_CGROUP_PARENT`'s slice (`scopeRefusal`), a parameter so that a
 * test can stand another in — and the variable to unset. Every task it filed would be refused its start, so it refuses first, exit 2.
 * `undefined` where no limit is set, never probing, or where the host holds one; a value either variable refuses is thrown as it is.
 * @param config The settings the daemon is given, its memory limit and slice read from them.
 * @param scope Probes a scope in the slice it is given and answers why the host cannot hold one, or undefined where it can; `scopeRefusal`
 * by default.
 */
const limitRefusal = (config: Settings, scope: (parent?: string) => string | undefined = scopeRefusal) => {
  const { memory, cgroupParent: parent } = ceilings(config);
  if (memory === undefined) return undefined;
  const why = scope(parent);
  if (why === undefined) return undefined;
  return new Invalid({
    message: `${why} The daemon would file every session under WF_MEMORY_LIMIT=${memory}, and each would be refused its start: unset WF_MEMORY_LIMIT${parent === undefined ? '' : ' and WF_CGROUP_PARENT'} to start without a limit, or start the daemon where systemd's user manager runs.`,
    details: { causes: [{ reason: 'FieldValueNotSupported', field: 'env.WF_MEMORY_LIMIT' }] },
  });
};

/**
 * The daemon: refused before anything where its memory limit cannot be held on this host (`limitRefusal`, `WF_MEMORY_LIMIT`), or where a
 * setting its steps read does not read (`WF_VERIFY_REST`, `WF_KEEP_WORKTREES`), since a step the run controller cannot take is tried
 * again after a wait and never ends the daemon; then the
 * store's lease taken as `holder` (`takeStore`, refused by name while another daemon of either kind ticks it) and let go as its scope
 * closes, however it ends, so a signal that stops it leaves the store free at once; the engine's attached sessions held (`hold`) inside
 * it, so as the scope closes each is let go between two tool calls, before the lease, and what that hold serves on its own port written
 * onto the lease beside the api's url (`heldServes`), by this process, which is the one that holds it — so another process on this
 * store can follow one of those sessions live rather than off the files; its series and the caller's (`series`) born at zero and
 * exported so (`DAEMON_SERIES`, `seriesBorn`) before anything counts into them; its line in the feed (`saidStarted`); `onTaken`; the
 * program controller, once the api's url is on the lease so a program is filed with it; then a pass on `e` each time a wake names a key
 * (`runController`), each written down (`passed`) and logged (`logPass`), through whatever logger
 * the process provides. It
 * beats on a fiber forked in the scope, so a long pass is not taken for stalled and taken over mid-pass, and it fails at the first pass
 * that finds the store taken over (`stillHeld`, `takenFromLine`). On another fiber in the scope it asks each harness for its quota, at
 * once and every `QUOTA_EVERY_MS` (`askedQuota`, through `quota` where given), sets the quota's gauges at each good reading
 * (`QUOTA_METRICS`), and hands each pass the latest reading, which the pass keeps among the recent and so in the series. The
 * controllers run on fibers of their own (`subscriptionController`, `nemiaController`, `programController`, `factoryController`; the
 * list is `docs/architecture.md`, *The controllers*), and the run controller is this loop (`runController`). On another it gives back the
 * worktrees of the ended runs that are due (`teardown`), which no pass waits on. On another, once the first pass has
 * answered and every `DISK_EVERY` after, it measures what the store takes on the disk (`disk`), asking the engine what it keeps by
 * task, and hands each pass the latest reading as it does the quota: no pass walks the store, and a sweep that failed leaves the passes
 * none. On another, once the first pass has answered and every `RETAIN_EVERY` after, it removes the installed releases no one needs
 * and the copy of the runtime's journals once the import is fourteen days old (`retain`), pinning the one this process runs: by then
 * each session it adopted has recorded what it runs on. On another, once the
 * first pass has answered and every `FROZEN_SWEEP_EVERY` after, or when a run is deleted, it removes the frozen content no run names
 * (`frozenSweep`). On another, once the first pass has answered and as runs are written, it lists the files steps left, a row for each
 * (`productSweep`). On another, ten minutes after the first pass has answered and once a day after, it has what ended runs still keep
 * twice of their output reduced, by a process of its own (`outputSweep`).
 * On another, once the first pass has answered and every hour after, it packs the journals of the tasks that settled
 * days ago (`journalPacking`). On another, once the first pass has answered, when a run finishes and every `TOKEN_SWEEP_EVERY` after,
 * it deletes the records of the session tokens whose sessions ended (`tokenSweep`). On another, once the first pass has answered and
 * every `OWN_TASKS_EVERY` after, it forgets the tasks it filed for itself, of no run, once they are old or replaced
 * (`ownTasksSweep`). On another, once the first pass has answered,
 * an archive install asks for the newest release every six hours
 * (`releaseCheck`), unless `NEMIA_RELEASE_CHECK=off`. As it takes the store it raises the store's floor to the oldest release
 * that reads what this one writes, never lowering it (`raiseStoreFloor`), each factory's file an earlier release wrote moved
 * first into one list of volumes (`volumesMoved`), and the runtime's journal files, imported into the store's tasks once
 * (`journalsMoved`, before the engine holds anything, its beat already running so a long import is not taken for a dead daemon), so
 * `nemia upgrade` refuses to go back past it, and puts the person's
 * credential in place (`credentialKept`), so the person's `nemia` on this machine presents a token with nothing typed. Before the
 * engine holds anything it puts the store's tools folder first on its own PATH, its release's `bin/` and its place's tools after it and
 * their variables set (`toolsOnPath`), and adopts each harness a release carries that the tools folder lacks (`adoptedAtStart`); once the
 * engine holds, it files the install of each harness an upgrade carries that is not at its pin (`carriedFiled`); on another it reads the
 * machine's needs every `NEEDS_EVERY` (`needs`), into the memory the process gives (`NeedsMemory`) or one of its own, its place's
 * needs among them, and every pass reads them, so a run that has filed nothing waits on a missing need (`runNeeds`). On another,
 * once the first pass has answered and every `NEEDS_EVERY` after, it reads the store's readiness over that memory (`readied`),
 * and hands each pass the latest read, whose moves the pass writes to the feed: `not ready` while a piece a run waits on is
 * missing, `ready` once none is. On another it reads the definitions' files again every `DEFINITIONS_EVERY` for the index
 * (`definitionSweep`), looks at the factories' files for edits made outside Nemia (`outsideEditSweep`), and compacts the keyspace
 * every `KEYSPACE_COMPACT_EVERY` (`compaction`), keeping at least the last 5 minutes of revisions a watch can start from. All of it with
 * its event loop watched (`eventLoopWatched`): the loop's delay recorded into a histogram exported with the rest (`EVENT_LOOP_DELAY`), and
 * a stall of a second or more logged once, naming the span that was running as the loop came back; and its memory recorded every 10 s
 * (`memoryWatched`), its V8 heap and its resident size, exported beside it (`MEMORY`).
 * @param e The engine every pass runs on, whose sessions the daemon holds.
 * @param options Its interval, its repository, its kind and the rest of what it runs with (`UpOptions`).
 */
export const up = (e: Engine, options: UpOptions) =>
  eventLoopWatched(memoryWatched(daemon(e, options))) satisfies Effect.Effect<
    never,
    unknown,
    Scope.Scope | PlaceService | StoreRoot | StoreConfig
  >;

/**
 * Each factory file an earlier release wrote, moved into one list of volumes through the Factory door (`moveVolumes`), at every start,
 * so a start stopped half way is finished by the next: each moved logged, and each left as it was warned of with why, the daemon going on
 * (a file left reads as one that does not, naming `nemia up`, until it is fixed by hand).
 */
const volumesMoved = Effect.gen(function* () {
  const { moved, left, skillOverrides } = yield* (yield* FactoryDoor).factories.moveVolumes();
  for (const file of skillOverrides)
    yield* Effect.logInfo(`${file}: the skills it turned off are rows of the factory's list of skills now, each only named.`);
  for (const file of moved) yield* Effect.logInfo(`${file} moved into one list of volumes: its repositories are its writable volumes.`);
  for (const { file, why } of left) yield* Effect.logWarning(`${file} was left in the shape an earlier release wrote: ${why}.`);
});

/**
 * The first list of each factory's skills written where it has none (`skillListsWritten`), at every start, before and after the files of
 * an earlier release are moved, since a file in that shape reads as none until it is moved: each factory logged that it wrote one, and
 * each that could not, with the fix its message names, the daemon going on.
 */
const skillListsKept = Effect.gen(function* () {
  const { written, problems } = yield* skillListsWritten(yield* StoreRoot);
  for (const factory of written) yield* Effect.logInfo(`${factory}: its list of skills was written from what it uses.`);
  for (const { factory, message } of problems) yield* Effect.logWarning(`${factory}: its list of skills was not written: ${message}`);
});

/** Fails, saying who took the store, where `held` is no longer the lease of `home`: the check before each pass. */
const stillOwned = (home: string, held: TakenStore['held'], holder: HolderKind) =>
  Effect.suspend(() => {
    const by = stillHeld(home, held);
    return by
      ? Effect.fail(new Conflict({ message: takenFromLine(by, home, holder), details: { causes: [{ reason: 'StoreHeld' }] } }))
      : Effect.void;
  });

/** The settings a sweep reads later, read as the daemon starts, so one that does not read stops it there. */
const settingsRead = (config: Settings) => [
  config.verifyRest,
  config.keepWorktrees,
  config.teardownSucceededDays,
  config.teardownFailedDays,
  config.teardownTranscriptsDays,
  config.teardownDutyHours,
  config.dutyLateMinutes,
];

/** The sweeps `up` forks once its first pass has answered, each a loop of its own, none waiting on another. */
const sweepsOf = (finished: PubSub.PubSub<string>) => [
  retain([leaseRelease(runningRelease())]),
  frozenSweep(),
  productSweep(),
  journalPacking(),
  tokenSweep(finished),
  ownTasksSweep(),
  factoryDeletionSweep(),
];

/** The daemon `up` runs with its event loop watched: its doc says what it does. */
const daemon = (e: Engine, { every, repo, holder, series = [], onTaken, quota, models, scope }: UpOptions) =>
  Effect.gen(function* () {
    const config = yield* StoreConfig;
    const home = yield* StoreRoot;
    const unheld = yield* Effect.try({ try: () => limitRefusal(config, scope), catch: (err) => err });
    if (unheld) return yield* Effect.fail(unheld);
    yield* Effect.try({
      try: () => settingsRead(config),
      catch: (err) => err,
    });
    const taken = yield* Effect.acquireRelease(
      Effect.try({
        try: () => takeStore(home, { every, cwd: repo, by: holder, release: leaseRelease(runningRelease()) }),
        catch: (err) => err,
      }),
      ({ held }) => Effect.sync(() => releaseStore(home, held)),
    );
    yield* Effect.forkScoped(Effect.forever(Effect.sleep(every).pipe(Effect.andThen(Effect.sync(() => beat(home, taken.held))))));
    yield* skillListsKept;
    yield* volumesMoved;
    yield* journalsMoved(home);
    yield* skillListsKept;
    yield* Effect.try({ try: () => raiseStoreFloor(home), catch: (err) => err });
    yield* credentialKept(home).pipe(Effect.andThen(proposalKeyspace(home)));
    const declared = (yield* PlaceService).declared;
    yield* Effect.try({ try: () => toolsOnPath(home, process.env, runningRelease(), declared), catch: (err) => err });
    yield* adoptedAtStart(home, runningRelease());
    const memo = (yield* NeedsMemory) ?? needsMemo(home);
    memo.placeNeeds = declared.needs ?? [];
    const served = yield* e.hold();
    if (served) yield* Effect.sync(() => heldServes(home, served.cards));
    yield* over(e)(carriedFiled(home, runningRelease()));
    yield* seriesBorn([...DAEMON_SERIES, ...series]);
    let reading: Reading = {};
    yield* Effect.forkScoped(
      Effect.forever(
        Effect.suspend(() => askedQuota(e, reading, quotaHarnesses(), quota)).pipe(
          Effect.andThen((next) => Effect.sync(() => (reading = next))),
          Effect.andThen(Effect.sleep(QUOTA_EVERY_MS)),
        ),
      ),
    );
    yield* Effect.forkScoped(modelsAskedEvery(models ?? ((name) => e.models(name)), home));
    yield* Effect.forkScoped(over(e)(subscriptionController()));
    yield* Effect.forkScoped(over(e)(nemiaController()));
    yield* Effect.forkScoped(factoryController());
    yield* Effect.all([clones(), compaction(), definitionSweep(), over(e)(serverPackages())].map((loop) => Effect.forkScoped(loop)));
    yield* Effect.all([outsideEditSweep(), needs(memo)].map((loop) => Effect.forkScoped(loop)));
    const finished = yield* Effect.acquireRelease(PubSub.sliding<string>(1), PubSub.shutdown);
    const ws = freshWorkingSet({ finished });
    workingSetGiven(e, ws);
    const held = () => [...ws.advanced.values()];
    yield* Effect.forkScoped(over(e)(teardown(held, finished)));
    const answered = yield* Deferred.make<void>();
    let measured: DiskReading | undefined;
    yield* Effect.forkScoped(Deferred.await(answered).pipe(Effect.andThen(disk(held, (read) => void (measured = read))), over(e)));
    const sweeps = sweepsOf(finished);
    yield* Effect.all(sweeps.map((sweep) => Effect.forkScoped(Deferred.await(answered).pipe(Effect.andThen(sweep), over(e)))));
    yield* Effect.forkScoped(Deferred.await(answered).pipe(Effect.andThen(releaseCheck(runningRelease()))));
    yield* Effect.forkScoped(Deferred.await(answered).pipe(Effect.andThen(outputSweep())));
    let ready: Readiness | undefined;
    yield* Effect.forkScoped(Deferred.await(answered).pipe(Effect.andThen(readied(memo, (read) => void (ready = read))), over(e)));
    yield* saidStarted(taken);
    if (onTaken) yield* onTaken(taken);
    yield* Effect.forkScoped(over(e)(programController()));
    let said = NOTHING_SAID;
    let bareSaid: string | undefined;
    return yield* runController(
      { repo, workingSet: ws, quota: () => reading, disk: () => measured, readiness: () => ready, nemia: () => outdatedNow(home) },
      stillOwned(home, taken.held, holder),
      (pass) =>
        Effect.gen(function* () {
          passed(home, taken.held);
          yield* Deferred.succeed(answered, undefined);
          said = yield* logPass(pass, said);
          bareSaid = yield* bareLogged(e, home, bareSaid);
        }),
    ).pipe(Effect.provideService(NeedsMemory, memo), over(e));
  }) satisfies Effect.Effect<never, unknown, Scope.Scope | PlaceService | StoreRoot | StoreConfig>;

/**
 * The tools folder's `bin/` of the store at `home` made (`toolsBinDir`) and put first on `env`'s PATH (`pathLedByTools`, which ends it
 * with the folder of the Node this process runs), then the `bin/` of the release this process runs, where it is an install that holds a
 * launcher there, then the place's `toolsPath` folders, and its `toolsEnv` set, each made absolute under the tools folder, all once: what
 * the daemon does to its own environment as it starts, so every session, check and fix it starts — whether the service or a person
 * started it — finds a tool a fix installed there, and the tools mise installs, with no profile edited. The release's own `bin/` is what a
 * walled session's `nemia` runs from: the wall gives it that release's folder and not the pointer `releases/current`, so the tools
 * folder's link (`linkNemia`) names nothing there and the search goes on; and a switch of the pointer changes nothing for a session at
 * work. Answers the folder.
 * @param home The store's directory (`WF_ROOT`).
 * @param env The environment whose PATH is led and whose tool variables are set, written in place; the process's own as the daemon starts.
 * @param running The release this process runs.
 * @param declared The place's tool folders, put on the PATH, and tool variables, each a folder under the tools folder; none by default.
 */
export const toolsOnPath = (
  home: string,
  env: Record<string, string | undefined>,
  running: Running,
  declared: Pick<PlaceDeclared, 'toolsEnv' | 'toolsPath'> = {},
) => {
  const bin = toolsBinDir(home);
  fs.mkdirSync(bin, { recursive: true });
  const own = path.join(running.root, 'bin');
  const placed = [
    ...(running.kind === 'install' && fs.existsSync(path.join(own, 'nemia')) ? [own] : []),
    ...(declared.toolsPath ?? []).map((folder) => path.join(toolsDir(home), folder)),
  ];
  const [first = bin, ...rest] = pathLedByTools(home, env.PATH).split(path.delimiter);
  env.PATH = [first, ...placed, ...rest.filter((entry) => !placed.includes(entry))].join(path.delimiter);
  for (const [name, folder] of Object.entries(declared.toolsEnv ?? {})) env[name] = path.join(toolsDir(home), folder);
  return bin;
};

/**
 * The trees a harness may be carried in: the release `running` runs, where it is an install (a checkout's is its own), and each
 * installed release.
 * @param home The store's directory (`WF_ROOT`).
 * @param running The release this process runs.
 */
const carryTrees = (home: string, running: Running) => [...(running.kind === 'install' ? [running.root] : []), ...releaseTrees(home)];

/**
 * Before the daemon's first pass: each harness a release carries in its own tree and the tools folder has no program of, adopted into
 * it (`adoptBundled`), so a session runs on it at once. Said once each; an adoption that fails is a warning, and the daemon starts.
 * @param home The store's directory (`WF_ROOT`).
 * @param running The release this process runs.
 */
export const adoptedAtStart = (home: string, running: Running) =>
  Effect.try({ try: () => adoptBundled(home, carryTrees(home, running)), catch: (err) => err }).pipe(
    Effect.tap((adopted) =>
      Effect.forEach(adopted, (a) =>
        Effect.logInfo(`adopted the ${a.name} harness ${a.version} a release carried (${a.from}) into the tools folder`),
      ),
    ),
    Effect.catch((err) =>
      Effect.as(Effect.logWarning(`no harness a release carries was adopted: ${err instanceof Error ? err.message : String(err)}`), []),
    ),
  );

/** Whether a fix of `need` was started in the store at `home` within a fix's deadline: one an earlier start filed may still run. */
const fixUnderWay = (home: string, need: string, now: number) =>
  fixRecords(home).some((record) => record.need === need && now - Date.parse(record.startedAt) < FIX_DEADLINE_SECONDS * 1000);

/**
 * Once at the daemon's start: each harness an upgrade carries (`upgradeCarries`, over what the tools folder holds activated and the
 * releases carry) that is not at this release's pin (`atPin`) has its install filed as a fix (`startFix`, the need's first fix), unless
 * one of it was started within a fix's deadline. A fix refused is a warning: `nemia doctor` lists the need with its fix.
 */
const carriedFiled = Effect.fn('carriedFiled')(function* (home: string, running: Running) {
  const pinned = pinnedHarnesses();
  const carried = upgradeCarries(
    harnessesHeld(home, carryTrees(home, running), pinned),
    pinned.map((h) => h.name),
  );
  const now = Date.now();
  for (const harness of pinned.filter((h) => carried.includes(h.name) && !atPin(home, h) && !fixUnderWay(home, h.name, now))) {
    yield* startFix({ need: harness.name, index: 0 }).pipe(
      Effect.andThen(() =>
        Effect.logInfo(`filed the install of the ${harness.name} harness at ${harness.needs.pin}, which an upgrade carries`),
      ),
      Effect.catchCause((cause) =>
        Effect.logWarning(
          `the install of the ${harness.name} harness at ${harness.needs.pin} was not filed: nemia doctor lists it with its fix`,
          cause,
        ),
      ),
    );
  }
});

/**
 * The api's word once it listens: `url`, where it serves the board, written into the lease this process holds at the store `home`, so
 * `nemia get runs`, `/api/daemon` and a refused daemon name it. Answers whether it was written: not when the lease is another's, or let go.
 * @param home The store's directory (`WF_ROOT`).
 * @param url Where the api serves the board.
 */
export const holdUrl = (home: string, url: string) => heldUrl(home, url);

/**
 * The signals that stop a command, each with the code the process exits with once the command has let go of what it held: 128 + its number.
 */
const SIGNALS = [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
] as const;

/**
 * Runs `program` as the process's command. SIGINT, SIGTERM and SIGHUP interrupt it, and once its finalizers have run the process exits 130,
 * 143 or 129, by the signal that came. Otherwise the promise resolves with its value, or rejects with what it failed or died with, that
 * very value, so a refusal's `exitCode` reaches the caller. The handlers are its own, taken before the program starts, since its fiber
 * runs at once as far as it can without yielding — the store taken, the first pass begun — and taken off as it ends: a second signal
 * while the finalizers run is Node's to handle. The keyspaces the process opened are closed last (`keyspacesClosed`).
 *
 * Not the `runMain` of `@effect/platform-node`'s NodeRuntime: its teardown exits 130 on any interruption, whatever signal came, it
 * handles no SIGHUP, and it hands no failure back to the caller.
 * @param program The command to run.
 */
export function runMain<A, E>(program: Effect.Effect<A, E>) {
  return new Promise<A>((resolve, reject) => {
    let stoppedWith: number | undefined;
    const stops = SIGNALS.map(([signal, code]) => {
      const stop = () => {
        stoppedWith = code;
        Effect.runFork(Fiber.interrupt(fiber));
      };
      process.once(signal, stop);
      return [signal, stop] as const;
    });
    const fiber = Effect.runFork(program.pipe(Effect.ensuring(keyspacesClosed)));
    fiber.addObserver((exit) => {
      for (const [signal, stop] of stops) process.off(signal, stop);
      if (stoppedWith !== undefined) process.exit(stoppedWith);
      if (Exit.isSuccess(exit)) resolve(exit.value);
      else reject(Cause.squash(exit.cause));
    });
  });
}
