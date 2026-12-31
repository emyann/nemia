/**
 * The programs' controller (`controller/program.verb.ts` is its loop; this file is its beat): each beat, the factories' programs read
 * again (`declaredPrograms`: each factory whose template declares some, from its tree's wiring), the controller's record of the tasks
 * it keeps (`record.store.ts`) read against the engine, and what is owed done (`programsDue`): each program served by one task, a task
 * that serves one and is held by none filed, and one nobody declares asked to stop. A task's id holds a digest of everything it is filed
 * with, so a daemon that files a program another way (its environment, its secrets, its command) stops the old task, and files the new
 * one on the beat after the old has ended: one process at a time works for a factory's program and writes its state folder.
 *
 * A program that names a key of a Secret with no value is not filed, and says what it waits for (`programAwaits`); one that runs goes on
 * where a key is removed. The engine is filed the key's name, and asks its value as it starts the process.
 *
 * A program's task is the program harness (the runtime's command harness under a name of its own, in a pool no session ceiling bounds),
 * long-lived (`restartPolicy: 'Always'`): its restart and its back-off are the runtime's, never this controller's. A task that settled
 * after a stop was asked of it is forgotten by the engine, which files an id once, and filed again where its id is declared again; one
 * that settled with no stop asked is filed again under its id only once a key it names was set since, or where a person starts it again
 * (`restart.verb.ts`).
 *
 * A program runs in its factory's tree with the factory's carried files (`WF_CARRIED_FILES`), a folder of its own to keep state in
 * (`STATE_DIRECTORY`, state.store.ts) and its own session token (`WF_SESSION_TOKEN`), minted as it is filed, in the factory and no
 * run's. One that says it is `shared` runs once for every factory whose declaration and carried files are the same: from a copy of
 * those files, in a folder of its task's (`RUNTIME_DIRECTORY`, serving.store.ts) where it is told the factories to serve, each with its
 * state folder, and says those it works for, under a token of no factory, which acts in those it serves (`acts.ts`). A factory joins and
 * leaves it while it runs; one that leaves for another task is served by that one once this one says it left. Where a factory's carried
 * files do not read, its shared program runs apart, as one that is not shared.
 *
 * Level-triggered: it carries nothing between beats, so a restart owes what the record, the folders and the engine say. The record is
 * written before what it says is done, so a kill leaves a task known and undone, never done and unknown.
 *
 * A verb: it reaches the runtime through the client (`EngineService`), run by the program controller (`controller/program.verb.ts`,
 * which `up` starts), and the token door (`TokenDoor`) at the store root `up` is given.
 */
import path from 'node:path';
import { Effect } from 'effect';
import { secretEnvOf } from '../secret/index.ts';
import { programAwaits, programAwaitsSaid } from './awaits.verb.ts';
import { holdersOf, isLate, type DutyHolders } from '../duty/index.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { passEnv } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { namesPassed } from '../pass-env/pass-env.ts';
import { EngineService, asked, wallCarried, type Engine } from '../runtime-client.ts';
import { TokenDoor } from '../token/token.store.ts';
import { SESSION_SECRET, SESSION_TOKEN } from '../filed/filed.ts';
import { needsEnv } from '../needs/needs.verb.ts';
import { ownBin } from '../nemia/nemia.store.ts';
import { apiUrlOn } from '../daemon/daemon.store.ts';
import { PROGRAM_PRIORITY } from '../status/status.ts';
import { CARRIED_FOLDER } from '../step/step.ts';
import { ENGINE_MOVED, writesPublished } from '../pace/pace.store.ts';
import { programStateDir, programStateMade, STATE_DIRECTORY } from './state.store.ts';
import {
  PROGRAM_HARNESS,
  PROGRAM_RESOURCES,
  claimOf,
  keptAfter,
  programAwaiting,
  programDownMessage,
  programPath,
  programStatus,
  programTaskId,
  programServedLater,
  programWaitsOn,
  programsDue,
  sharedTaskId,
  stillLeaving,
  type ProgramHeld,
  type ProgramStanding,
} from './program.ts';
import { carriedDigest } from './carried.store.ts';
import { programsKept, programsRecorded, programsWritten, type KeptProgram } from './record.store.ts';
import {
  carriedPut,
  factoriesTold,
  RUNTIME_DIRECTORY,
  servingForgotten,
  servingSaid,
  sharedCarried,
  sharedDir,
  sharedHeld,
  sharedRemoved,
} from './serving.store.ts';
import { admissionWords, type HeldBack } from '../list/list.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import type { Run } from '../record/record.ts';
import type { FiledProgram } from '../../contracts/programs-kept.contract.ts';
import { DEFAULT_NAMESPACE, type FactoryListing, type Program } from '../factory/factory.ts';

/**
 * A program's task as the engine is asked to file it: the program harness, long-lived, its line run by the shell, its stdout and stderr one
 * stream, the tools folder and the daemon's own bin first on its path and the wall an install carries last (`programPath`), its carried
 * files, the variables its declaration gives it, its session token and each key of a Secret named as secrets the engine gives it, and the
 * memory a program asks (`PROGRAM_RESOURCES`) in place of a session's defaults, at a priority above every step and check
 * (`PROGRAM_PRIORITY`). Where an api ticks the store, its url too, as `NEMIA_SERVER`, so a program reaches the api without a CLI.
 * @param home The store's root folder.
 * @param server The url of the api ticking the store, or undefined where none does.
 * @param program The program as the template declares it.
 * @param of What this task is: the title it is briefed under, the folder it runs in, its carried files, its own variables, and the
 * factory it is told and whose Secrets it names, none for a shared one, which names none.
 */
const programFiling = (
  home: string,
  server: string | undefined,
  program: Program,
  of: {
    readonly title: string;
    readonly cwd: string;
    readonly carriedFiles: string;
    readonly env: Readonly<Record<string, string>>;
    readonly factory?: string;
  },
) => {
  const given = secretEnvOf(of.factory ?? '', program.env);
  const base = {
    ...given.env,
    PATH: programPath(ownBin(), process.env.PATH, wallCarried()),
    ...(server === undefined ? {} : { NEMIA_SERVER: server }),
    ...of.env,
  };
  return {
    harness: PROGRAM_HARNESS,
    restartPolicy: 'Always',
    priority: PROGRAM_PRIORITY,
    brief: `program ${of.title}: ${program.run}`,
    cwd: of.cwd,
    resources: PROGRAM_RESOURCES,
    config: {
      command: ['sh', '-c', `exec 2>&1\n${program.run}`],
      env: needsEnv(home, base, { carriedFiles: of.carriedFiles, ...(of.factory === undefined ? {} : { factory: of.factory }) }),
      secretEnv: { ...given.secretEnv, [SESSION_TOKEN]: SESSION_SECRET },
    },
  } satisfies Omit<Parameters<Engine['file']>[0], 'id'>;
};

/** The carried folder of a factory's tree. */
const carriedOf = (tree: string) => path.join(tree, 'workflows', CARRIED_FOLDER);

/**
 * A program a factory declares, with the id of the task that is to serve it and what that task is filed with; for a shared one, the
 * carried files the task runs a copy of (`carried`); for one that says it is shared and runs apart, why (`apart`).
 */
export type Declared = {
  readonly id: string;
  readonly claim: string;
  readonly name: string;
  readonly factory: string;
  readonly program: Program;
  readonly filing: ReturnType<typeof programFiling>;
  readonly carried?: { readonly dir: string; readonly digest: string };
  readonly apart?: string;
};

/** What a shared program's task is filed with, run from the folder `dir` with the carried files `carriedFiles`. */
const sharedFiling = (home: string, server: string | undefined, name: string, program: Program, dir: string, carriedFiles: string) =>
  programFiling(home, server, program, { title: name, cwd: carriedFiles, carriedFiles, env: { [RUNTIME_DIRECTORY]: dir } });

/** The digest of the carried folder `dir`, or why it does not read. */
const carriedRead = (dir: string) => {
  try {
    return { carried: { dir, digest: carriedDigest(dir) } };
  } catch (err) {
    return { apart: err instanceof Error ? err.message : String(err) };
  }
};

/**
 * Every program the listed factories declare, each with what its task is filed with and its id (`programTaskId`, `sharedTaskId`): a
 * factory with no tree, or none declared, gives none, and a factory the listing could not read gives none.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root folder, whose tools folder and own variables a program's environment holds, beside this
 * process's PATH and the names it lets through.
 */
export const declaredPrograms = (listing: readonly FactoryListing[], home: string) => {
  const server = apiUrlOn(home);
  const { passed } = namesPassed(passEnv(process.env));
  return listing.flatMap((f) => {
    if ('error' in f || f.tree === undefined || f.programs === undefined) return [];
    const { tree, programs, name: factory, generation } = f;
    return Object.entries(programs).map(([name, program]) => {
      const said = { claim: claimOf(factory, name), name, factory, program };
      const read = program.shared === true ? carriedRead(carriedOf(tree)) : undefined;
      if (read?.carried !== undefined) {
        const { carried } = read;
        const id = sharedTaskId(name, sharedFiling(home, server, name, program, '', ''), program, carried.digest, passed);
        const filing = sharedFiling(home, server, name, program, sharedDir(home, id), sharedCarried(home, id));
        return { ...said, id, filing, carried } satisfies Declared;
      }
      const filing = programFiling(home, server, program, {
        title: `${name} of ${factory}`,
        cwd: tree,
        carriedFiles: carriedOf(tree),
        env: { [STATE_DIRECTORY]: programStateDir(home, factory, name) },
        factory,
      });
      const id = programTaskId(factory, name, filing, program, generation, passed);
      return { ...said, id, filing, ...(read === undefined ? {} : { apart: read.apart }) } satisfies Declared;
    });
  });
};

/**
 * The program's token for its task `id`, minted through the token door: in its factory, or none for a shared one, no run's, live while its
 * task is unsettled.
 */
const programToken = (d: Declared) =>
  Effect.flatMap(TokenDoor, (door) =>
    door.tokens.mint({
      agent: d.name,
      holds: 'program',
      factory: d.carried === undefined ? d.factory : null,
      run: null,
      workflow: null,
      step: null,
      attempt: 1,
      task: d.id,
    }),
  );

/**
 * A program's task as its status reads it, off the engine's view of it: its state, and where it stands with admission and why, in
 * words.
 * @param view The engine's view of the task: its state, its admission and why it waits.
 */
const heldOfView = (view: {
  readonly state: ProgramHeld;
  readonly admission?: 'queued' | 'admitted' | undefined;
  readonly waits?: HeldBack | undefined;
}) =>
  ({
    ...view.state,
    admission: view.admission,
    words: view.waits === undefined ? undefined : admissionWords(view.waits),
  }) satisfies ProgramHeld;

/** A task of the engine's as a beat reads it (`FiledProgram`), with the factories it was told to leave and may still work for. */
type HeldProgram = FiledProgram & { readonly leaving: readonly string[] };

/**
 * The tasks the controller keeps, each with the factories it serves and leaves: the record's, a bare id of an older record read through the
 * token its task was filed with, which names its factory and its program.
 */
const keptBefore = Effect.fnUntraced(function* (home: string) {
  const door = yield* TokenDoor;
  return yield* Effect.forEach(programsRecorded(home), (one) =>
    typeof one !== 'string'
      ? Effect.succeed(one)
      : Effect.map(
          door.tokens.of(one),
          (token) =>
            ({
              id: one,
              program: token?.agent ?? '',
              shared: false,
              generation: 1,
              factories: token === null || token.factory === null ? [] : [token.factory],
              leaving: [],
            }) satisfies KeptProgram,
        ),
  );
});

/** When the task `state` settled, as near as the engine says: its last attempt's end, else that one's start, else its filing. */
const settledAt = (state: ProgramHeld) => {
  const last = state.attempts.at(-1);
  return last?.endedAt ?? last?.startedAt ?? state.filedAt ?? '';
};

/**
 * The engine's view of the tasks `ids`, each with the claims it may still work for, and whether a key it names was set since it settled,
 * by when each was last set (`setAt`); one it holds none under left out.
 */
const heldOf = Effect.fnUntraced(function* (
  e: Engine,
  home: string,
  ids: ReadonlySet<string>,
  kept: readonly KeptProgram[],
  setAt: ReadonlyMap<string, string | null>,
) {
  const held: HeldProgram[] = [];
  for (const id of ids) {
    const { state } = yield* asked('view', e.view(id));
    if (!state.filedAt) continue;
    const entry = kept.find((one) => one.id === id);
    const settled = Boolean(state.settled);
    const leaving =
      entry === undefined || settled
        ? []
        : entry.shared
          ? stillLeaving(entry, yield* Effect.sync(() => servingSaid(home, id)))
          : entry.leaving;
    const holds = entry === undefined || settled ? [] : [...entry.factories, ...leaving].map((factory) => claimOf(factory, entry.program));
    const valueSet = settled && (setAt.get(id) ?? '') > settledAt(state);
    held.push({ id, settled, stopRequested: Boolean(state.stopRequested), valueSet, holds, leaving });
  }
  return held;
});

/**
 * Whether the engine forgot the settled task `id`, so its id can be filed again: false, with a warning, where it could not yet (its
 * harness still holds the session), which the next beat asks again.
 */
const forgotten = (e: Engine, id: string) =>
  e.forget([id], { yes: true }).pipe(
    Effect.as(true),
    Effect.catch((err) =>
      Effect.as(Effect.logWarning(`The program task ${id} could not be filed again on this beat: ${err.message}`), false),
    ),
  );

/**
 * Whether the state folder of the program `d` is there for its factory, made where it is absent. False, with a warning naming the
 * factory, where it cannot be: that factory alone is not served, and the next beat tries again.
 * @param home The store's root folder.
 * @param d The program, as its factory declares it.
 */
const stateReady = (home: string, d: Declared) =>
  Effect.try({
    try: () => programStateMade(home, d.factory, d.name),
    catch: (err) => (err instanceof Error ? err.message : String(err)),
  }).pipe(
    Effect.as(true),
    Effect.catch((why) =>
      Effect.as(
        Effect.logWarning(
          `The program ${d.name} of ${d.factory} is not served: its state folder ${programStateDir(home, d.factory, d.name)} could not be made ready: ${why}. Put that right, and the daemon serves it within seconds.`,
        ),
        false,
      ),
    ),
  );

/**
 * Makes ready what the task `entry` needs beside the engine and its factories' state, and answers whether it is: for a shared one, its
 * copy of the carried files and the factories it is told. False, with a warning, where it could not, which the next beat tries again.
 * @param home The store's root folder.
 * @param entry The task, with the factories it serves from now on.
 * @param d A program it serves, or undefined where it serves none.
 * @param filing Whether it is about to be filed, so what an earlier process of it said is forgotten.
 */
const readied = (home: string, entry: KeptProgram, d: Declared | undefined, filing: boolean) =>
  Effect.try({
    try: () => {
      if (!entry.shared) return true;
      if (d?.carried !== undefined && !carriedPut(home, entry.id, d.carried)) return false;
      if (filing) servingForgotten(home, entry.id);
      const factories = entry.factories.map((name) => ({ name, stateDirectory: programStateDir(home, name, entry.program) }));
      factoriesTold(home, entry.id, { generation: entry.generation, factories });
      return true;
    },
    catch: (err) => (err instanceof Error ? err.message : String(err)),
  }).pipe(
    Effect.catch((why) => Effect.as(Effect.logWarning(`The program task ${entry.id} could not be made ready on this beat: ${why}`), false)),
  );

/** Removes the folder of each shared task the controller no longer keeps, once the engine holds it no more or it has settled. */
const sweptShared = Effect.fnUntraced(function* (e: Engine, home: string, kept: readonly KeptProgram[]) {
  for (const id of yield* Effect.sync(() => sharedHeld(home))) {
    if (kept.some((one) => one.id === id)) continue;
    const { state } = yield* asked('view', e.view(id));
    if (!state.filedAt || state.settled) yield* Effect.sync(() => sharedRemoved(home, id));
  }
});

/**
 * One beat over the programs `declared`: the tasks of the record and those declared read off the engine (a program restored has left the
 * record and may still have its stopped task there); the state folder of each factory to serve made, one whose folder cannot be left out
 * (`stateReady`); the record of who serves whom written before anything is told or filed; then what it says done, each task owed filed (a
 * stopped one forgotten first) and each owed a stop asked, and the engine woken where any was (`ENGINE_MOVED`). Answers what was owed:
 * what to file, a task no factory is ready for left out, and what to stop.
 * @param declared The programs the factories' templates declare now (`declaredPrograms`).
 */
export const programsBeat = Effect.fn('programsBeat')(function* (declared: readonly Declared[]) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const before = yield* keptBefore(home);
  const awaits = yield* Effect.forEach(declared, (d) =>
    Effect.map(programAwaits(d), ({ said, setAt }) => ({ id: d.id, claim: d.claim, awaits: said.length > 0, setAt })),
  );
  const setAt = new Map(awaits.map((one) => [one.id, one.setAt]));
  const held = yield* heldOf(e, home, new Set([...before, ...declared].map((one) => one.id)), before, setAt);
  const due = programsDue(awaits, held);
  const owed = declared.filter((d) => due.serve.some((s) => s.claim === d.claim));
  const served = yield* Effect.filter(owed, (d) =>
    d.carried === undefined && !due.file.includes(d.id) ? Effect.succeed(true) : stateReady(home, d),
  );
  const file = new Set(due.file.filter((id) => served.some((d) => d.id === id)));
  const kept = keptAfter(before, held, served);
  yield* Effect.sync(() => programsWritten(home, kept));
  for (const d of declared)
    if (d.apart !== undefined)
      yield* Effect.logWarning(`The program ${d.name} of ${d.factory} runs apart from the other factories': ${d.apart}`);
  for (const entry of kept) {
    const d = served.find((one) => one.id === entry.id);
    const filing = file.has(entry.id);
    const ready = yield* readied(home, entry, d, filing);
    if (d === undefined || !filing || !ready) continue;
    if (held.some((h) => h.id === d.id) && !(yield* forgotten(e, d.id))) continue;
    yield* programToken(d);
    yield* asked('file', e.file({ id: d.id, ...d.filing }));
  }
  for (const h of held.filter((one) => one.settled && !one.stopRequested && !one.valueSet && due.serve.some((s) => s.id === one.id)))
    yield* Effect.logWarning(programDownMessage(h.id));
  for (const id of due.stop) yield* asked('stop', e.stop(id).pipe(Effect.catchTag('StopRefused', () => Effect.void)));
  yield* sweptShared(e, home, kept);
  if (file.size + due.stop.length > 0) yield* writesPublished([ENGINE_MOVED]);
  return { file: [...file], stop: due.stop };
});

/** One beat: the programs declared read, then `programsBeat` over them. */
export const programsOnce = Effect.fn('programsOnce')(function* () {
  const home = yield* StoreRoot;
  return yield* programsBeat(declaredPrograms(yield* listedAt(home), home));
});

/**
 * The task a reader finds a declared program under, off the controller's record: the one that serves it, or else the one that ran it before
 * and has not ended its work for the factory (`ahead`), or else its own id: that of its own task, not filed yet, or of a shared one that
 * does not serve the factory, filed or not (`without`). The record's id is not the reader's own where the controller
 * filed it from another environment (an api started with `--no-tick` beside the daemon).
 * @param kept The tasks the controller keeps (`programsKept`).
 * @param d The program as its factory declares it.
 */
export const taskOf = (kept: readonly KeptProgram[], d: Declared) => {
  const of = (named: 'factories' | 'leaving') => kept.find((one) => one.program === d.name && one[named].includes(d.factory));
  const serving = of('factories');
  const found = serving ?? of('leaving');
  const without = serving === undefined && d.carried !== undefined && (found === undefined || found.id === d.id);
  return {
    id: found?.id ?? d.id,
    shared: found?.shared ?? d.carried !== undefined,
    ahead: serving === undefined && found !== undefined,
    without,
  };
};

/**
 * Where a declared program runs, as every reader says it: its task and whether factories share it, off the record, and its status, off
 * the engine's view of that task (`programStatus`), a task every factory it serves reads alike; Waiting, naming the task, where another
 * still works for the factory, or where the shared one does not serve it, and Waiting, saying what to set, where no process of it is live
 * and a key it names has no value.
 * @param e The engine the program's task is read from.
 * @param kept The tasks the controller keeps (`programsKept`).
 * @param d The program as its factory declares it.
 */
export const programStandAt = Effect.fn('programStandAt')(function* (e: Engine, kept: readonly KeptProgram[], d: Declared) {
  const { id, shared, ahead, without } = taskOf(kept, d);
  if (without) return { id, shared, status: programServedLater(id) };
  if (ahead) return { id, shared, status: programWaitsOn(id) };
  const held = heldOfView(yield* asked('view', e.view(id)));
  const live = held.filedAt !== undefined && held.settled === null;
  const said = live ? [] : yield* programAwaitsSaid(d);
  return { id, shared, status: said.length > 0 ? programAwaiting(said) : programStatus(held, id) };
});

/**
 * Where each of the programs `declared` stands, by the factory's name (`programStandAt`).
 * @param e The engine the programs' tasks are read from.
 * @param home The store's root folder.
 * @param declared The programs the factories declare (`declaredPrograms`).
 */
export const standingOf = Effect.fn('standingOf')(function* (e: Engine, home: string, declared: readonly Declared[]) {
  const standing = new Map<string, ProgramStanding[]>();
  const kept = programsKept(home);
  for (const d of declared) {
    const { status } = yield* programStandAt(e, kept, d);
    const one = { name: d.name, writes: d.program.writes, phase: status.phase, message: status.message } satisfies ProgramStanding;
    standing.set(d.factory, [...(standing.get(d.factory) ?? []), one]);
  }
  return standing;
});

/**
 * Who holds each duty of each factory now, off one listing: for a factory, by its name (`default` for a run that names none), the
 * programs that declare one, nobody where it declares none or is gone, and null where it does not read, so nobody can say.
 * @param home The store's root folder.
 */
export const dutyHoldersAt = Effect.fn('dutyHoldersAt')(function* (home: string) {
  const listing = yield* listedAt(home);
  return (factory: string | undefined) => {
    const found = listing.find((l) => l.name === (factory ?? DEFAULT_NAMESPACE));
    const holders: DutyHolders = found === undefined ? new Map() : 'error' in found ? null : holdersOf(found.programs ?? {});
    return holders;
  };
});

/**
 * Where every factory's programs stand, by the factory's name (`standingOf` over what the store's factories declare). Read once for a
 * listing of runs, only by a caller whose runs wait on a condition.
 * @param e The engine the programs' tasks are read from.
 * @param home The store's root folder.
 */
export const programsStanding = Effect.fn('programsStanding')(function* (e: Engine, home: string) {
  return yield* standingOf(e, home, declaredPrograms(yield* listedAt(home), home));
});

/**
 * Whether what is said of a run names a program of its factory: a step of it waits on a condition, or a duty of it is late.
 * @param run The run, whose duties are read.
 * @param steps The steps it is judged by.
 * @param told The time now, and after how long a duty is late.
 */
export const namesPrograms = (
  run: Pick<Run, 'duties'>,
  steps: readonly StepSpec[],
  told: { readonly now: number; readonly lateMs: number },
) => steps.some((s) => stepChecks(s).some((c) => c.condition !== undefined)) || (run.duties ?? []).some((duty) => isLate(duty, told));

/**
 * Where the programs of the factory of each of `runs` stand, by the run's id (`programsStanding`): read only where what is said of one of
 * the runs names a program (`namesPrograms`), so a listing of runs that wait on none reads none.
 * @param e The engine the programs' tasks are read from.
 * @param home The store's root folder.
 * @param runs The runs, each with the steps it is judged by.
 * @param told The time now, and after how long a duty is late.
 */
export const programsOfRuns = Effect.fn('programsOfRuns')(function* (
  e: Engine,
  home: string,
  runs: readonly { readonly run: Run; readonly steps: readonly StepSpec[] }[],
  told: { readonly now: number; readonly lateMs: number },
) {
  const programs = new Map<string, readonly ProgramStanding[]>();
  const waiting = runs.filter(({ run, steps }) => namesPrograms(run, steps, told));
  if (waiting.length === 0) return programs;
  const standing = yield* programsStanding(e, home);
  for (const { run } of waiting) programs.set(run.id, standing.get(run.factory ?? DEFAULT_NAMESPACE) ?? []);
  return programs;
});
