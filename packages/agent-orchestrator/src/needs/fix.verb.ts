/**
 * A need's fix, started and followed: `startFix` finds the fix a person asks for — of a builtin place, of a harness the runtime declares,
 * of a factory's workflow, or of a place's repository need in a factory's repository — refuses one a person types (`typed`), one that
 * takes a need away while an unfinished run needs it (`removes`, `runsHoldingRemoval`), and one a workflow or a repository of an
 * untrusted factory declares (`fixRefusal`), and files it on the runtime as a command task, so its output is
 * kept whole and it outlives the request that started it (a device-code sign-in waits minutes on a person); `fixOf` reads it back through
 * the engine, its phase and the end of what it printed; `followFix` follows that output as it grows, then the fix as it ended. Once a fix
 * is seen settled, the machine's needs are read again at once (`needsOnce`), so a run held on what it fixed starts on the next pass. A
 * verb, reaching the runtime through the client.
 */
import { randomBytes } from 'node:crypto';
import { Effect, Exit, Option, Stream } from 'effect';
import { HARNESS_DECLARATIONS } from 'agent-runtime/vocabulary';
import { JOB_PHASE_MEANS, type Fix, type FixPhase, type FixStart, type Need, type NeedFix } from 'objects';
import { asked, EngineService, tried, type Engine, type TaskView } from '../runtime-client.ts';
import { pathLedByTools, StoreRoot, toolsDir } from '../config/root.store.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { noFactoryLine, type FactoryListing } from '../factory/factory.ts';
import { workflowNeedsRead } from '../folder/folder.store.ts';
import { carriedDirOf } from '../frozen/frozen.store.ts';
import { PlaceService } from '../place/place.store.ts';
import { toolsNeed } from '../release/nemia-link.store.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { walkRuns } from '../runs/runs.store.ts';
import { stepsOf } from '../steps/steps.verb.ts';
import { assess } from '../tick/assess.ts';
import { readRun } from '../tick/told.verb.ts';
import { MOMENTUM } from '../status/status.ts';
import { trustCommandOf } from '../trust/trust.ts';
import { untrustedPlaces } from '../trust/untrusted.verb.ts';
import { harnessOfNeed, runsHoldingRemoval, type RunNeeding } from './harness.ts';
import { fixRefusal, type FixOrigin } from './needs.ts';
import {
  declaredHarnessNeeds,
  factoryRepository,
  factoryWorkflows,
  isRepositoryNeed,
  NeedsMemory,
  needsOnce,
  runNeedNames,
  type FactoryWorkflow,
} from './needs.verb.ts';
import { JOBS_KEPT_DAYS } from '../forget/own/own.ts';
import { latestFixRecord, readFixRecord, writeFixRecord, type FixRecord } from './fix.store.ts';
import { runEnded } from '../run-ending/run-ending.ts';
import { jobPhaseOf } from './job.ts';

/** How long a fix may run: a device-code sign-in waits on a person for minutes, and a code lives about as long. */
export const FIX_DEADLINE_SECONDS = 900;

/** Whether a fix started at `startedAt` is young enough to be held against a new start of it while it is still pending. */
const withinDeadlines = (startedAt: string) => Date.now() - Date.parse(startedAt) < 2 * FIX_DEADLINE_SECONDS * 1000;

/** How much of the end of a fix's output its read carries (`fixOf`). */
const FIX_TAIL_BYTES = 16_384;

/** How often a follow of a fix's output reads it again while the fix runs (`followFix`). */
const FIX_FOLLOW_MS = 500;

/**
 * The variable an ask's answer reaches a fix's command in: `NEMIA_ANSWER_` and its name in capitals, any other character `_`.
 * @param name The ask's name, as the fix declares it.
 */
export const answerVariable = (name: string) => `NEMIA_ANSWER_${name.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;

/**
 * Where a fix was declared: a builtin place's machine need, a harness's need, the store's own (`toolsNeed`), a factory's workflow, or a
 * place's need of a factory's repository (`repository`), run there.
 */
type Origin = 'place' | 'harness' | 'store' | 'workflow' | 'repository';

/**
 * A fix found: the need, the fix, its index among the need's fixes, where it was declared, a workflow's live folders for its env, and the
 * repository a repository need's fix runs in.
 */
type FixFound = {
  readonly need: Need;
  readonly fix: NeedFix;
  readonly index: number;
  readonly origin: Origin;
  readonly listing?: Exclude<FactoryListing, { error: string }>;
  readonly folders?: { readonly workflowFiles: string; readonly carriedFiles: string };
  readonly repository?: string;
};

/** The fixes of a need, each with where it was declared: a workflow's that `fills` a place need first, then the place's own. */
type Declared = { readonly fix: NeedFix; readonly origin: Origin };

/**
 * The factory `name` of `all`, the store's factories as the Factory door lists them; refused (`NotFound`) where there is none, or its
 * record does not read.
 */
function factoryNamed(all: readonly FactoryListing[], name: string) {
  const found = all.find((f) => f.name === name);
  if (found === undefined)
    throw new NotFound({
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueNotFound', field: 'payload.factory' }] },
      message: `${noFactoryLine(
        name,
        all.map((f) => f.name),
      )} Name a factory nemia get factories lists with --factory.`,
    });
  if ('error' in found)
    throw new NotFound({
      details: { kind: 'Factory', name, causes: [{ reason: 'FieldValueInvalid' }] },
      message: `${found.file} ${found.error}: fix or remove the file (nemia delete factories/${name}).`,
    });
  return found;
}

/** A need with its fixes as declared, and, for a workflow's, its factory and the folders its fix runs with. */
type Declaring = Pick<FixFound, 'listing' | 'folders' | 'repository'> & {
  readonly need: Need | undefined;
  readonly declared: readonly Declared[];
};

/**
 * The need `start` names of the factory and workflow it names, as its files are now: the workflow's own, or a place need it fills, its
 * fixes before the place's. Refused (`NotFound`) for a factory or a workflow that is not there.
 */
function workflowDeclaring(
  all: readonly FactoryListing[],
  placeNeeds: readonly Need[],
  start: FixStart & { factory: string; workflow: string },
) {
  const listing = factoryNamed(all, start.factory);
  const workflow = factoryWorkflows([listing]).find((w) => w.workflow === start.workflow);
  if (workflow === undefined)
    throw new NotFound({
      details: { kind: 'Factory', name: start.factory, causes: [{ reason: 'FieldValueNotFound', field: 'payload.workflow' }] },
      message: `the factory ${start.factory} offers no workflow ${start.workflow}: name one of ${listing.workflows.join(', ') || 'its workflows (it offers none)'} with --workflow.`,
    });
  const folders = { workflowFiles: workflow.dir, carriedFiles: carriedDirOf(workflow.dir) };
  const own = workflowNeedsRead(workflow.dir, workflow.settings).needs;
  const ofWorkflow = (fixes: readonly NeedFix[] | undefined) =>
    (fixes ?? []).map((fix) => ({ fix, origin: 'workflow' })) satisfies Declared[];
  const mine = own.find((n) => n.name === start.need && (n.fills === undefined || !placeNeeds.some((p) => p.name === n.fills)));
  if (mine !== undefined)
    return { need: mine, declared: ofWorkflow(mine.fixes), listing, folders, ...ownRepository(mine, workflow) } satisfies Declaring;
  const placed = placeNeeds.find((p) => p.name === start.need);
  const fillers = own.filter((n) => placed !== undefined && n.fills === placed.name).flatMap((n) => ofWorkflow(n.fixes));
  const places = (placed?.fixes ?? []).map((fix) => ({ fix, origin: 'place' }) satisfies Declared);
  return { need: placed, declared: [...fillers, ...places], listing, folders } satisfies Declaring;
}

/**
 * The repository a workflow's own `need` is fixed in: its factory's first (`FactoryWorkflow.repository`) where it says `scope:
 * repository`, none where it says no scope; refused (`Invalid`) for a repository need of a factory with no repository, which the store's
 * files never hold (a factory's file names one at least) and a factory's type allows.
 * @param need The workflow's own need, with its scope.
 * @param workflow The factory's workflow, with its factory's repository where it has one.
 */
export function ownRepository(need: Need, workflow: FactoryWorkflow) {
  if (!isRepositoryNeed(need)) return {};
  if (workflow.repository === undefined)
    throw new Invalid({
      details: { kind: 'Factory', name: workflow.factory, causes: [{ reason: 'NoRepository' }] },
      message: `${need.name} is fixed in the factory ${workflow.factory}'s repository, and it has none: file the factory on a repository, then start the fix again.`,
    });
  return { repository: workflow.repository };
}

/**
 * The need `start` names of the factory it names alone: a place's repository need, its fix run in the factory's repository
 * (`factoryRepository`). Refused (`NotFound`) for a factory that is not there, and (`Invalid`) for a need of no repository, which a
 * workflow names with the factory.
 */
function repositoryDeclaring(all: readonly FactoryListing[], placeNeeds: readonly Need[], start: FixStart & { factory: string }) {
  const need = placeNeeds.find((p) => p.name === start.need && isRepositoryNeed(p));
  if (need === undefined)
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'need' }] },
      message: `${start.need} is no need of a factory's repository: name a workflow's need with --factory ${start.factory} --workflow <workflow>, or a place's or a harness's with neither (nemia doctor lists each with the command that fixes it).`,
    });
  const listing = factoryNamed(all, start.factory);
  const repository = factoryRepository(listing);
  return {
    need,
    declared: (need.fixes ?? []).map((fix) => ({ fix, origin: 'repository' })),
    listing,
    ...(repository === undefined ? {} : { repository }),
  } satisfies Declaring;
}

/**
 * The need `start` names where it is declared, with its fixes: of the workflow named of the factory named (`workflowDeclaring`), of the
 * factory named alone (`repositoryDeclaring`), else a machine need of the builtin places (`placeNeeds`), of a harness (`harnessNeeds`)
 * or of the store itself (`toolsNeed`, the tools folder's `nemia`).
 */
function declaringOf(
  home: string,
  all: readonly FactoryListing[],
  placeNeeds: readonly Need[],
  harnessNeeds: readonly Need[],
  start: FixStart,
) {
  const { factory, workflow } = start;
  if (factory !== undefined && workflow !== undefined)
    return workflowDeclaring(all, placeNeeds, { ...start, factory, workflow }) satisfies Declaring as Declaring;
  if (factory !== undefined) return repositoryDeclaring(all, placeNeeds, { ...start, factory }) satisfies Declaring as Declaring;
  const placed = placeNeeds.find((p) => p.name === start.need && !isRepositoryNeed(p));
  const harnessed = placed === undefined ? harnessNeeds.find((h) => h.name === start.need) : undefined;
  if (harnessed !== undefined)
    return {
      need: harnessed,
      declared: (harnessed.fixes ?? []).map((fix) => ({ fix, origin: 'harness' })),
    } satisfies Declaring as Declaring;
  const stored = placed === undefined ? [toolsNeed(home)].find((n) => n.name === start.need) : undefined;
  if (stored !== undefined)
    return { need: stored, declared: (stored.fixes ?? []).map((fix) => ({ fix, origin: 'store' })) } satisfies Declaring as Declaring;
  return { need: placed, declared: (placed?.fixes ?? []).map((fix) => ({ fix, origin: 'place' })) } satisfies Declaring as Declaring;
}

/**
 * The fix `start` asks for, found where it was declared: a machine need of the builtin places (`placeNeeds`) or of a harness
 * (`harnessNeeds`) when no factory is named, a place's repository need of the factory named alone (`repositoryDeclaring`), else a need of
 * the workflow named of the factory named (`workflowDeclaring`). Refused (`NotFound`) for a factory, a workflow or a need that is not
 * there, and (`Invalid`) for a workflow named without its factory, and an index no fix of the need has.
 */
function fixFound(
  home: string,
  all: readonly FactoryListing[],
  placeNeeds: readonly Need[],
  harnessNeeds: readonly Need[],
  start: FixStart,
) {
  const index = start.index ?? 0;
  const { factory, workflow } = start;
  if (factory === undefined && workflow !== undefined)
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.factory' }] },
      message: `nemia doctor fix ${start.need}: a workflow's need is named by its factory and its workflow together: give both, --factory <factory> --workflow <workflow>, or neither for a place's or a harness's need.`,
    });
  const { need, declared, listing, folders, repository } = declaringOf(home, all, placeNeeds, harnessNeeds, start);
  if (need === undefined)
    throw new NotFound({
      details: { causes: [{ reason: 'FieldValueNotFound', field: 'need' }] },
      message: `no need ${start.need} is declared ${workflow === undefined ? 'by a builtin place nor a harness' : `by ${factory}'s workflow ${workflow} nor its place`}: nemia doctor lists every need with the command that fixes it.`,
    });
  const chosen = declared[index];
  if (chosen === undefined || !Number.isInteger(index))
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'index' }] },
      message: declared.length
        ? `${need.name} has ${declared.length} fix${declared.length === 1 ? '' : 'es'}: give --index from 0 to ${declared.length - 1}, or leave it out for the first.`
        : `${need.name} declares no fix the server can start: ${need.message}. Put it in place by hand, then nemia doctor reads it again.`,
    });
  return {
    need,
    fix: chosen.fix,
    index,
    origin: chosen.origin,
    ...(listing && { listing }),
    ...(folders && { folders }),
    ...(repository === undefined ? {} : { repository }),
  };
}

/** The answers `start` gives, each to the ask of the fix its name names; refused (`Invalid`) where one is left out or none asks it. */
function answersOf(found: FixFound, start: FixStart) {
  const asks = found.fix.asks ?? [];
  const given = start.answers ?? {};
  const left = asks.filter((a) => !given[a.name]?.trim());
  const unasked = Object.keys(given).filter((name) => !asks.some((a) => a.name === name));
  if (left.length || unasked.length)
    throw new Invalid({
      details: { causes: [{ reason: 'FieldValueInvalid', field: 'answer' }] },
      message: `${found.need.name}'s fix ${unasked.length ? `asks no ${unasked.join(', ')}` : `asks ${left.map((a) => `${a.name} (${a.message})`).join(', ')}`}: give ${asks.length ? asks.map((a) => `--answer ${a.name}=<value>`).join(' ') : 'no --answer'}.`,
    });
  return Object.fromEntries(asks.map((a) => [answerVariable(a.name), given[a.name] ?? '']));
}

/**
 * Starts the fix `start` asks for, and answers it as a `Fix`, `pending`: found where it was declared (`fixFound`); refused (`Invalid`,
 * naming its command) where it is one a person types (`typed`); refused (`Invalid`, naming `nemia factory trust <factory>`) where a
 * workflow or a repository of a factory whose places are not trusted declares it (`fixRefusal`); refused (`Conflict`, naming `nemia
 * cancel <run>` for each) where it takes a need away (`removes`) that an unfinished run needs (`runsHoldingRemoval`); and refused where
 * an answer it asks is left out (`answersOf`); then filed on the runtime as a command task on the host, outside the wall
 * (`MACHINE_HARNESS`), since it changes the machine, its stdout and stderr one stream, under `FIX_DEADLINE_SECONDS`, in the store's
 * folder (a place's or a workflow's need of `scope: repository` in the factory's first repository), with the tools folder first on its
 * PATH and as `NEMIA_TOOLS`, each answer as `NEMIA_ANSWER_<NAME>`, and a workflow's fix its factory's live folders as a step is told them
 * (`WF_WORKFLOW_FILES`, `WF_CARRIED_FILES`); its record kept under `<home>/fixes/<id>.json`. The runtime runs it on the daemon's next
 * pass, the store paused or not. A fix of the same need, factory, workflow and index that is still pending or running, and was started
 * less than twice its deadline ago, is answered as the engine reports it now, its output left to `fixOf`, and nothing is filed: one at a
 * time, whoever asks, and the second start's answers are not used.
 */
export const startFix = Effect.fn('startFix')(function* (start: FixStart) {
  const home = yield* StoreRoot;
  const place = yield* PlaceService;
  const e = yield* EngineService;
  const placeNeeds = place.declared.needs ?? [];
  const harnessNeeds = (yield* NeedsMemory)?.harnessNeeds ?? declaredHarnessNeeds();
  const all = yield* listedAt(home);
  const found = yield* tried(() => fixFound(home, all, placeNeeds, harnessNeeds, start));
  yield* refusedStart(e, home, { placeNeeds, harnessNeeds }, found);
  const answers = yield* tried(() => answersOf(found, start));
  const standing = yield* standingFix(e, home, found, start);
  if (standing !== undefined) return standing;
  const id = `fix-${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`;
  const env = {
    PATH: pathLedByTools(home, process.env.PATH),
    NEMIA_TOOLS: toolsDir(home),
    ...(found.origin === 'workflow' && found.folders
      ? { WF_WORKFLOW_FILES: found.folders.workflowFiles, WF_CARRIED_FILES: found.folders.carriedFiles }
      : {}),
    ...answers,
  };
  const record: FixRecord = {
    id,
    need: found.need.name,
    ...(start.factory === undefined ? {} : { factory: start.factory }),
    ...(start.workflow === undefined ? {} : { workflow: start.workflow }),
    index: found.index,
    ...(found.fix.code === undefined ? {} : { code: found.fix.code }),
    taskId: id,
    startedAt: new Date().toISOString(),
  };
  yield* tried(() => writeFixRecord(home, record));
  yield* asked(
    'file',
    e.file({
      id,
      harness: 'machine',
      priority: MOMENTUM,
      brief: `fix ${found.need.name}: ${found.fix.message}`,
      cwd: found.repository ?? home,
      deadlineSeconds: FIX_DEADLINE_SECONDS,
      config: { command: ['sh', '-c', `exec 2>&1\n${found.fix.command}`], env },
    }),
  );
  return fixRead(record, 'pending', undefined, '');
});

/**
 * The fix of `found`'s need, factory, workflow and index that is still at work as the engine reports it now, and was started
 * less than twice its deadline ago; none where there is none, the engine holds no filing of its task, or the engine's read fails.
 */
const standingFix = Effect.fnUntraced(function* (e: Engine, home: string, found: FixFound, start: FixStart) {
  const latest = latestFixRecord(home, {
    need: found.need.name,
    index: found.index,
    ...(start.factory === undefined ? {} : { factory: start.factory }),
    ...(start.workflow === undefined ? {} : { workflow: start.workflow }),
  });
  if (latest === undefined || latest.index !== found.index || !withinDeadlines(latest.startedAt)) return undefined;
  const seen = yield* Effect.exit(asked('view', e.view(latest.taskId)));
  if (!Exit.isSuccess(seen)) return undefined;
  const phase = jobPhaseOf(seen.value.state);
  return phase !== undefined && JOB_PHASE_MEANS[phase].atWork ? fixRead(latest, phase, seen.value, '') : undefined;
});

/**
 * Whether `found` may be started, failing where not: a fix a person types (`Invalid`, naming its command); a workflow's or a repository's
 * fix of a factory whose places are not trusted (`fixRefusal`, `Invalid`, naming the trust); a fix that takes a need away while an
 * unfinished run needs it (`runsHoldingRemoval`, `Conflict`, naming `nemia cancel <run>` for each).
 */
const refusedStart = Effect.fnUntraced(function* (
  e: Engine,
  home: string,
  needs: { readonly placeNeeds: readonly Need[]; readonly harnessNeeds: readonly Need[] },
  found: FixFound,
) {
  if (found.fix.kind === 'signs-in')
    return yield* Effect.fail(
      new Invalid({
        details: { causes: [{ reason: 'ByPerson', field: 'fix' }] },
        message: `${found.need.name}'s fix is a sign-in a person makes from the Setup page of the board, with the account they approve in their browser, so no fix the server starts does it: press Sign in there.`,
      }),
    );
  if (found.fix.kind === 'typed')
    return yield* Effect.fail(
      new Invalid({
        details: { causes: [{ reason: 'ByPerson', field: 'fix' }] },
        message: `${found.need.name}'s fix is typed by a person on the server, as the user the daemon runs as, since it asks what no fix the server starts can read: type ${found.fix.command} there, then nemia doctor reads the need again.`,
      }),
    );
  if (found.listing !== undefined && (found.origin === 'workflow' || found.origin === 'repository')) {
    const factory = found.listing.name;
    const untrusted = yield* untrustedPlaces([found.listing], home);
    const origin: FixOrigin = { kind: 'workflow', trusted: untrusted.length === 0 };
    if (fixRefusal(origin) === 'untrusted')
      return yield* Effect.fail(
        new Invalid({
          details: { kind: 'Factory', name: factory, causes: [{ reason: 'Untrusted' }] },
          message: `${found.need.name}'s fix is declared ${found.origin === 'workflow' ? `by the factory ${factory}'s workflow` : `for the factory ${factory}'s repository`}, and its places are not trusted (${untrusted.map((u) => u.place).join(', ')}): ${trustCommandOf(factory)} trusts them, then start the fix again.`,
        }),
      );
  }
  if (found.fix.kind !== 'removes') return;
  const holding = runsHoldingRemoval(found.need.name, yield* unfinishedNeeding(e, home, needs, found.need.name));
  if (holding.length)
    return yield* Effect.fail(
      new Conflict({
        message: `${found.need.name} is needed by ${holding.length === 1 ? 'a run that has not finished' : `${holding.length} runs that have not finished`}: let ${holding.length === 1 ? 'it' : 'them'} finish, or stop each (${holding.map((id) => `nemia cancel ${id}`).join(', ')}), then nemia doctor fix ${found.need.name} --index ${found.index} again.`,
        details: { causes: [{ reason: 'InUse' }], users: holding },
      }),
    );
});

/**
 * The unfinished runs of the store `home` whose needs (`runNeedNames`) name `need`, each with its needs: every run not cancelled whose
 * needs name it, judged by its one read (`readRun`, `assess`) as the listing judges it — a run whose read fails counts as unfinished, and
 * `nemia cancel` lets it go. A run whose steps do not load is read with none.
 */
const unfinishedNeeding = Effect.fnUntraced(function* (
  e: Engine,
  home: string,
  needs: { readonly placeNeeds: readonly Need[]; readonly harnessNeeds: readonly Need[] },
  need: string,
) {
  return yield* walkRuns({ inPlay: true, uncancelled: true }, (runs) =>
    Effect.gen(function* () {
      const out: RunNeeding[] = [];
      for (const run of runs) {
        if (run.cancelledAt) continue;
        const steps = yield* stepsOf(run).pipe(Effect.orElseSucceed(() => []));
        const names = runNeedNames(home, needs, run, steps);
        if (!names.includes(need)) continue;
        const status = yield* readRun(e, run, { steps }).pipe(
          Effect.map(({ read }) => assess(read).status),
          Effect.orElseSucceed(() => 'running' as const),
        );
        if (!runEnded(status)) out.push({ run: run.id, needs: names });
      }
      return out;
    }),
  );
});

/** The `Fix` of `record` in `phase`, over its task's view and the end of its output. */
const fixRead = (record: FixRecord, phase: FixPhase, view: TaskView | undefined, output: string) => {
  const exitCode = view?.state.settled ? view.state.attempts.at(-1)?.exitCode : undefined;
  return {
    id: record.id,
    need: record.need,
    ...(record.factory === undefined ? {} : { factory: record.factory }),
    ...(record.workflow === undefined ? {} : { workflow: record.workflow }),
    phase,
    output,
    ...(record.code === undefined ? {} : { code: record.code }),
    ...(typeof exitCode === 'number' ? { exitCode } : {}),
  } satisfies Fix;
};

/** The record of the fix `id`, refused (`NotFound`) where the store has none, naming how one is started. */
const recordOf = (home: string, id: string) => {
  const record = readFixRecord(home, id);
  return record === undefined
    ? Effect.fail(
        new NotFound({
          details: { causes: [{ reason: 'FieldValueNotFound', field: 'fix' }] },
          message: `no fix ${id} is kept here: one that ended is forgotten ${JOBS_KEPT_DAYS} days after it started. nemia doctor fix <need> starts one, and prints its id.`,
        }),
      )
    : Effect.succeed(record);
};

/** The refusal for a fix whose task the engine holds no filing of: it is no fix, and the person starts it again. */
const lostFix = (record: FixRecord) =>
  new NotFound({
    details: { causes: [{ reason: 'UnknownTask', field: 'fix' }] },
    message: `the fix ${record.id} is not at the runtime, which holds no filing of its task: nemia doctor fix ${record.need} starts it again.`,
  });

/**
 * Once the fix of `record` has settled, the machine's needs read again at once over this process's memory (`needsOnce`), and the record
 * marked so it is done once: a run held on the need starts on the next pass, with no sweep's rest waited out. Nothing where the process
 * keeps no memory, which reads them afresh on every read.
 */
const sweptAfter = Effect.fnUntraced(function* (home: string, record: FixRecord, view: TaskView) {
  if (!view.state.settled || record.swept) return;
  const memo = yield* NeedsMemory;
  if (memo !== undefined) yield* needsOnce(memo);
  yield* tried(() => writeFixRecord(home, { ...record, swept: true }));
});

/**
 * The fix `id` as it stands, read through the engine: its phase, the end of what it printed (`FIX_TAIL_BYTES`), its exit code once
 * ended, and the pattern of its code. Refused (`NotFound`) for an id no fix was started under, and for one whose task the engine holds no
 * filing of, naming the command that starts it again. A fix seen settled for the first time has
 * the needs read again (`sweptAfter`).
 */
export const fixOf = Effect.fn('fixOf')(function* (id: string) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const record = yield* recordOf(home, id);
  const view = yield* asked('view', e.view(record.taskId));
  const phase = jobPhaseOf(view.state);
  if (phase === undefined) return yield* Effect.fail(lostFix(record));
  const output = (yield* asked('output', e.output(record.taskId, 'stdout', FIX_TAIL_BYTES))) ?? '';
  yield* sweptAfter(home, record, view);
  return fixRead(record, phase, view, output);
});

/** A harness install's last install: its fix's id and phase, and its exit code once it ended. */
export type LastInstall = { readonly id: string; readonly phase: FixPhase; readonly exitCode?: number };

/**
 * The last install the server started of each harness install among `needs`, by the need's name, as the engine reports it: the newest
 * fix record of the need (`latestFixRecord`), left out where that fix is the need's removal (`removes`), where the engine's read of its
 * task fails, or where the engine holds no filing of its task. A fix seen settled for the
 * first time has the needs read again (`sweptAfter`) before this answers, so what an install put in place reads met in the same read.
 * @param home The store's root folder.
 * @param needs The harness needs the read declares; only each harness's install is read.
 */
export const lastInstallsOf = Effect.fnUntraced(function* (home: string, needs: readonly Need[]) {
  const e = yield* EngineService;
  const out = new Map<string, LastInstall>();
  for (const need of needs) {
    if (harnessOfNeed(need.name, HARNESS_DECLARATIONS)?.part !== 'install') continue;
    const record = latestFixRecord(home, { need: need.name });
    if (record === undefined || need.fixes?.[record.index]?.kind === 'removes') continue;
    const seen = yield* Effect.exit(asked('view', e.view(record.taskId)));
    if (!Exit.isSuccess(seen)) continue;
    const phase = jobPhaseOf(seen.value.state);
    if (phase === undefined) continue;
    yield* sweptAfter(home, record, seen.value);
    const read = fixRead(record, phase, seen.value, '');
    out.set(need.name, { id: read.id, phase: read.phase, ...(read.exitCode === undefined ? {} : { exitCode: read.exitCode }) });
  }
  return out;
});

/** One moment of a fix followed: a piece of what it printed, in order, or its end, the fix as it ended. */
export type FixFollowed = { readonly kind: 'output'; readonly text: string } | { readonly kind: 'ended'; readonly fix: Fix };

/**
 * The fix `id`'s output followed as it grows (`FIX_FOLLOW_MS`): each piece it printed since the last read, once and in order, from its
 * first byte, then its end (`ended`, `fixOf`), after which the stream is over. Refused (`NotFound`) for an id no fix was started under.
 * Ends with that refusal for a fix whose task the engine holds no filing of, naming the command that starts it again. Read off the
 * runtime's kept stream every time, never remembered past the follow: a reader that comes back reads it whole again.
 * @param id The fix's id.
 * @param everyMs How long to wait between reads while the fix runs, in ms, `FIX_FOLLOW_MS` when absent.
 */
export const followFix = (id: string, everyMs: number = FIX_FOLLOW_MS) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    yield* recordOf(home, id);
    return Stream.paginate({ sent: 0, first: true }, (s: { sent: number; first: boolean }) =>
      Effect.gen(function* () {
        if (!s.first) yield* Effect.sleep(everyMs);
        const e = yield* EngineService;
        const record = yield* recordOf(home, id);
        const view = yield* asked('view', e.view(record.taskId));
        const phase = jobPhaseOf(view.state);
        if (phase === undefined) return yield* Effect.fail(lostFix(record));
        const whole = (yield* asked('output', e.output(record.taskId, 'stdout'))) ?? '';
        const text = whole.slice(s.sent);
        const pieces: FixFollowed[] = text ? [{ kind: 'output', text }] : [];
        if (!view.state.settled) return [pieces, Option.some({ sent: whole.length, first: false })] as const;
        yield* sweptAfter(home, record, view);
        const tail = whole.length > FIX_TAIL_BYTES ? whole.slice(-FIX_TAIL_BYTES) : whole;
        return [[...pieces, { kind: 'ended', fix: fixRead(record, phase, view, tail) } satisfies FixFollowed], Option.none()] as const;
      }),
    );
  });
