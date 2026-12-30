/**
 * The server's upgrade, started from the board or the MCP port and followed: `startUpgrade` judges the start (`tagRefusal`, then
 * `upgradeStartRefusal` over the store's floor and whether an upgrade is at work) and files `nemia upgrade <tag>` — the server's own code,
 * run exactly as typed at the machine — on the runtime as a command task, so it outlives the daemon its take-over restarts; `upgradeOf`
 * reads it back through the engine, its phase and the end of what it printed; `followUpgrade` follows that output as it grows, from its
 * first byte, then the upgrade as it ended, read again by whichever daemon serves the store; `upgradesRead` says the release going back
 * goes to (`previousRelease`, with the floor's words where it refuses it) and the store's last upgrade. A verb, reaching the runtime
 * through the client.
 */
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { Context, Effect, Option, Stream } from 'effect';
import { JOB_PHASE_MEANS, type Upgrade, type UpgradePhase, type UpgradeStart, type UpgradesRead } from 'objects';
import { JOBS_KEPT_DAYS } from '../forget/own/own.ts';
import { asked, EngineService, tried, type Engine, type TaskView } from '../runtime-client.ts';
import { StoreRoot } from '../config/root.store.ts';
import { alive } from '../process/alive.store.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { ASKED_PRIORITY } from '../status/status.ts';
import { queuedForOf } from '../list/list.ts';
import { jobPhaseOf } from '../needs/index.ts';
import { tagRefusal, type Running } from './release.ts';
import { buildUnderWay, installedReleases } from './release.store.ts';
import { readStoreFloor } from './archive.store.ts';
import { goingBackRefused, parseVersion, versionTag, type Version } from './floor.ts';
import { previousRelease, upgradeStartRefusal } from './upgrade-job.ts';
import { lastUpgradeRecord, readUpgradeRecord, writeUpgradeRecord, type UpgradeRecord } from './upgrade-job.store.ts';
import { runningRelease } from './version.verb.ts';

/** How long an upgrade may run: an archive's download and its carry, or a build's `npm ci`, build and checks, then the restart. */
const UPGRADE_DEADLINE_SECONDS = 3600;

/** How much of the end of an upgrade's output its read carries (`upgradeOf`). */
const UPGRADE_TAIL_BYTES = 16_384;

/** How often a follow of an upgrade's output reads it again while the upgrade runs (`followUpgrade`). */
const UPGRADE_FOLLOW_MS = 500;

/** The orchestrator's in-process CLI, which an archive carries as the repository tracks it (`tools/release/archive.ts`, `git archive`). */
const NEMIA_BIN = path.join(import.meta.dirname, '..', '..', 'bin', 'nemia.ts');

/**
 * The code the server runs (`runningRelease` by default): the release `from` of an upgrade and the one going back goes back from. A
 * test's app gives another (`Layer.succeed(RunningCode, () => …)`), so it reads an install where it runs from a checkout.
 */
export const RunningCode = Context.Reference<() => Running>('orchestrator/RunningCode', { defaultValue: () => runningRelease });

/**
 * The command an upgrade's task runs: this code's own Node on this package's `bin/nemia.ts`, `upgrade <tag>`, its stderr joined to its
 * stdout so a refusal is read in the one stream with the rest.
 * @param tag The tag the upgrade names.
 */
const upgradeCommand = (tag: string) => ['sh', '-c', 'exec 2>&1\nexec "$0" "$@"', process.execPath, NEMIA_BIN, 'upgrade', tag];

/**
 * Whether the task of `record` is at work (`jobPhaseOf`, `JOB_PHASE_MEANS`): its view read, and a task the engine cannot read, or holds
 * no filing of, counted as no upgrade at work, so a record the engine has forgotten never holds every start back.
 */
const atWork = (e: Engine, record: UpgradeRecord) =>
  e.view(record.taskId).pipe(
    Effect.map((view) => {
      const phase = jobPhaseOf(view.state);
      return phase !== undefined && JOB_PHASE_MEANS[phase].atWork;
    }),
    Effect.orElseSucceed(() => false),
  );

/**
 * Starts the upgrade `start` asks for and answers it as an `Upgrade`, `pending`: refused (`Invalid`) for a tag that names no release's
 * folder (`tagRefusal`); refused (`Conflict`) while an upgrade is at work — the store's last one, its task not settled, or a `nemia
 * upgrade` typed on the machine, building under `releases/` (`buildUnderWay`) — and for a tag older than the oldest release that reads
 * the store (`upgradeStartRefusal`), naming it; nothing is filed for any. Then filed on the runtime as a command task (`upgradeCommand`)
 * in the store's folder, `WF_ROOT` naming the store, under `UPGRADE_DEADLINE_SECONDS`, its record kept under `<home>/upgrades/<id>.json`.
 * The runtime runs it on the daemon's next pass, once a slot is free, the store paused or not (`MACHINE_HARNESS`). Its id ends in 128
 * random bits: the MCP port hands it out as the handle of a task (`LinkTask`'s `follow`), which no third party may guess.
 */
export const startUpgrade = Effect.fn('startUpgrade')(function* (start: UpgradeStart) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const running = (yield* RunningCode)();
  const { tag } = start;
  const wrong = tagRefusal(tag);
  if (wrong !== null)
    return yield* Effect.fail(new Invalid({ message: wrong, details: { causes: [{ reason: 'FieldValueInvalid', field: 'tag' }] } }));
  const last = yield* tried(() => lastUpgradeRecord(home));
  const lastAtWork = last === undefined ? false : yield* atWork(e, last);
  const typed = buildUnderWay(home, alive);
  const floor = readStoreFloor(home);
  const refusal = upgradeStartRefusal(parseVersion(tag), floor, lastAtWork || typed);
  if (refusal === 'in-flight')
    return yield* Effect.fail(
      new Conflict({
        message:
          lastAtWork && last !== undefined
            ? `an upgrade to ${last.tag} is at work (${last.id}): follow it on Settings, or GET /api/upgrades/${last.id}, and start another once it has ended.`
            : `nemia upgrade is building a release under ${path.join(home, 'releases')} on the server: let it end, then start the upgrade again.`,
        details: lastAtWork && last !== undefined ? { users: [last.id] } : {},
      }),
    );
  if (refusal === 'below-floor' && floor !== null)
    return yield* Effect.fail(
      new Conflict({ message: floorWords(tag, floor), details: { causes: [{ reason: 'FieldValueNotSupported', field: 'tag' }] } }),
    );
  const id = `upgrade-${Date.now().toString(36)}-${randomBytes(16).toString('hex')}`;
  const record: UpgradeRecord = {
    id,
    tag,
    ...(running.kind === 'install' ? { from: running.tag } : {}),
    taskId: id,
    startedAt: new Date().toISOString(),
  };
  yield* tried(() => writeUpgradeRecord(home, record));
  yield* asked(
    'file',
    e.file({
      id,
      harness: 'machine',
      priority: ASKED_PRIORITY,
      brief: `upgrade the server to ${tag}`,
      cwd: home,
      deadlineSeconds: UPGRADE_DEADLINE_SECONDS,
      config: { command: upgradeCommand(tag), env: { WF_ROOT: home } },
    }),
  );
  return upgradeRead(record, 'pending', undefined, '');
});

/** Why going back to `tag` is refused on a store whose floor is `floor`: the oldest release that reads it, and the upgrade that may go. */
const floorWords = (tag: string, floor: Version) => {
  const oldest = versionTag(floor);
  return `${tag} cannot read this store, which a newer release has run; the oldest release that can is ${oldest} (store.json): upgrade to ${oldest} or newer.`;
};

/**
 * The `Upgrade` of `record` over its task's view and the end of its output, and why it has not started while it is pending and the engine
 * holds it (`queuedForOf`): never a pause, which holds no upgrade, though a wait an older release journalled may still say one until the
 * next pass admits it.
 */
const upgradeRead = (record: UpgradeRecord, phase: UpgradePhase, view: TaskView | undefined, output: string) => {
  const exitCode = view?.state.settled ? view.state.attempts.at(-1)?.exitCode : undefined;
  const wait = JOB_PHASE_MEANS[phase].began ? null : queuedForOf(view?.waits);
  const queuedFor = wait === null || wait.for === 'paused' ? null : wait;
  return {
    id: record.id,
    tag: record.tag,
    ...(record.from === undefined ? {} : { from: record.from }),
    phase,
    output,
    ...(typeof exitCode === 'number' ? { exitCode } : {}),
    startedAt: record.startedAt,
    ...(queuedFor === null ? {} : { queuedFor }),
  } satisfies Upgrade;
};

/** The refusal for an upgrade whose task the engine holds no filing of: it is no upgrade, and the person starts it again. */
const lostUpgrade = (record: UpgradeRecord) =>
  new NotFound({
    message: `the upgrade ${record.id} is not at the runtime, which holds no filing of its task: Settings starts one again, or POST /api/upgrades.`,
    details: { causes: [{ reason: 'FieldValueNotFound', field: 'id' }] },
  });

/** The record of the upgrade `id`, refused (`NotFound`) where the store has none, saying how long one is kept and where they are read. */
const recordOf = (home: string, id: string) => {
  const record = readUpgradeRecord(home, id);
  return record === undefined
    ? Effect.fail(
        new NotFound({
          message: `no upgrade ${id} is kept here: one that ended is forgotten ${JOBS_KEPT_DAYS} days after it started. GET /api/server?include=upgrades names the last one, and Settings starts one.`,
          details: { causes: [{ reason: 'FieldValueNotFound', field: 'id' }] },
        }),
      )
    : Effect.succeed(record);
};

/**
 * The upgrade `id` as it stands, read through the engine: its phase, the end of what it printed (`UPGRADE_TAIL_BYTES`), and its exit code
 * once ended. Refused (`NotFound`) for an id no upgrade was started under, and for one whose task the engine holds no filing of, naming
 * how to start one again.
 */
export const upgradeOf = Effect.fn('upgradeOf')(function* (id: string) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const record = yield* recordOf(home, id);
  const view = yield* asked('view', e.view(record.taskId));
  const phase = jobPhaseOf(view.state);
  if (phase === undefined) return yield* Effect.fail(lostUpgrade(record));
  const output = (yield* asked('output', e.output(record.taskId, 'stdout', UPGRADE_TAIL_BYTES))) ?? '';
  return upgradeRead(record, phase, view, output);
});

/** One moment of an upgrade followed: a piece of what it printed, in order, or its end, the upgrade as it ended. */
export type UpgradeFollowed = { readonly kind: 'output'; readonly text: string } | { readonly kind: 'ended'; readonly upgrade: Upgrade };

/**
 * The upgrade `id`'s output followed as it grows (`UPGRADE_FOLLOW_MS`): each piece it printed since the last read, once and in order, from
 * its first byte, then its end (`ended`), after which the stream is over. Refused (`NotFound`) for an id no upgrade was started under, and
 * ended with that refusal for one whose task the engine holds no filing of.
 * Read off the runtime's kept stream every time, never remembered past the follow: a reader that comes back after the daemon restarted
 * reads it whole again.
 * @param id The upgrade's id.
 * @param everyMs How long to wait between two reads of its output, in ms: `UPGRADE_FOLLOW_MS` where absent.
 */
export const followUpgrade = (id: string, everyMs: number = UPGRADE_FOLLOW_MS) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const record = yield* recordOf(home, id);
    return Stream.paginate({ sent: 0, first: true }, (s: { sent: number; first: boolean }) =>
      Effect.gen(function* () {
        if (!s.first) yield* Effect.sleep(everyMs);
        const e = yield* EngineService;
        const view = yield* asked('view', e.view(record.taskId));
        const phase = jobPhaseOf(view.state);
        if (phase === undefined) return yield* Effect.fail(lostUpgrade(record));
        const whole = (yield* asked('output', e.output(record.taskId, 'stdout'))) ?? '';
        const text = whole.slice(s.sent);
        const pieces: UpgradeFollowed[] = text ? [{ kind: 'output', text }] : [];
        if (!view.state.settled) return [pieces, Option.some({ sent: whole.length, first: false })] as const;
        const tail = whole.length > UPGRADE_TAIL_BYTES ? whole.slice(-UPGRADE_TAIL_BYTES) : whole;
        const ended: UpgradeFollowed = { kind: 'ended', upgrade: upgradeRead(record, phase, view, tail) };
        return [[...pieces, ended], Option.none()] as const;
      }),
    );
  });

/**
 * The release going back goes to from `running` among the store's installed releases (`previousRelease`), with the floor's words where
 * going back to it is refused (`goingBackRefused`); null where none older is installed, or the server runs code from a repository.
 */
const previousOf = (home: string, running: Running) => {
  const own = running.kind === 'install' ? parseVersion(running.tag) : null;
  const installed = installedReleases(home).map((r) => ({ tag: r.tag, version: parseVersion(r.tag) }));
  const tag = previousRelease(installed, own);
  if (tag === null) return null;
  const target = parseVersion(tag);
  const floor = readStoreFloor(home);
  return target !== null && floor !== null && goingBackRefused(target, floor) ? { tag, refused: floorWords(tag, floor) } : { tag };
};

/**
 * What Settings reads of the server's upgrades: the release going back goes to (`previousOf`), and the store's last upgrade as it stands
 * (`upgradeOf`'s read), null where none was started or its task is one the engine cannot read or holds no filing of.
 */
export const upgradesRead = Effect.fn('upgradesRead')(function* () {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const running = (yield* RunningCode)();
  const previous = yield* tried(() => previousOf(home, running));
  const record = yield* tried(() => lastUpgradeRecord(home));
  if (record === undefined) return { previous, last: null } satisfies UpgradesRead;
  const last = yield* Effect.all([e.view(record.taskId), e.output(record.taskId, 'stdout', UPGRADE_TAIL_BYTES)]).pipe(
    Effect.map(([view, output]) => {
      const phase = jobPhaseOf(view.state);
      return phase === undefined ? null : upgradeRead(record, phase, view, output ?? '');
    }),
    Effect.orElseSucceed(() => null),
  );
  return { previous, last } satisfies UpgradesRead;
});
