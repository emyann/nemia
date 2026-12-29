/**
 * The programs' controller (`controller/program.verb.ts` is its loop; this file is its beat): each beat, the factories' programs read
 * again (`declaredPrograms`: each factory whose template declares some, from its tree's wiring), the controller's record of the tasks
 * it filed (`<home>/programs.json`) read against the engine, and what is owed done (`programsDue`): a program declared and held by no
 * task is filed, a task whose declaration, factory or filing is gone is asked to stop: its id holds a digest of everything it is filed
 * with (`programTaskId`), so a daemon that files a program another way (its environment, its secrets, its command) stops the old task,
 * and files the new one on the beat after the old has ended: one process at a time writes the program's state folder. A program's task
 * is the program harness (the runtime's command harness under a name of its own, in a pool no session ceiling bounds), long-lived
 * (`restartPolicy: 'Always'`): its restart and its back-off are the runtime's, never this controller's. A task that settled after a stop
 * was asked of it is forgotten by the engine, which files an id once, and filed again where its id is declared again; one that settled
 * with no stop asked is not filed again under its id. The program runs in its factory's tree with the factory's carried files
 * (`WF_CARRIED_FILES`), a folder of its own to keep state in (`STATE_DIRECTORY`, state.store.ts) and its own session token
 * (`WF_SESSION_TOKEN`), minted as it is filed, in the factory and no run's, so what it writes through the api (`nemia condition`) is a
 * token holder's. Level-triggered: it carries nothing between beats, so a restart owes what the record and the engine say.
 *
 * A verb: it reaches the runtime through the client (`EngineService`), run by the program controller (`controller/program.verb.ts`,
 * which `up` starts), and the token door (`TokenDoor`) at the store root `up` is given.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { holdersOf, isLate, type DutyHolders } from '../duty/index.ts';
import { listedAt } from '../factory/door/factories.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { EngineService, asked, type Engine } from '../runtime-client.ts';
import { TokenDoor } from '../token/token.store.ts';
import { SESSION_SECRET, SESSION_TOKEN } from '../filed/filed.ts';
import { needsEnv } from '../needs/needs.verb.ts';
import { ownBin } from '../nemia/nemia.store.ts';
import { apiUrlOn } from '../daemon/daemon.store.ts';
import { PROGRAM_PRIORITY } from '../status/status.ts';
import { CARRIED_FOLDER } from '../step/step.ts';
import { writesPublished } from '../pace/pace.store.ts';
import { programStateDir, programStateMade, STATE_DIRECTORY } from './state.store.ts';
import {
  PROGRAM_HARNESS,
  PROGRAM_RESOURCES,
  programDownMessage,
  programStatus,
  programTaskId,
  programsDue,
  isProgramTaskOf,
  type ProgramHeld,
  type ProgramStanding,
} from './program.ts';
import { admissionWords, type HeldBack } from '../list/list.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';
import type { Run } from '../record/record.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import type { FiledProgram } from '../../contracts/programs-due.contract.ts';
import { DEFAULT_NAMESPACE, type FactoryListing, type Program } from '../factory/factory.ts';

/** The name a beat says where it filed or stopped a task, so the engine's next move is made at once and not on the backstop. */
export const PROGRAMS_MOVED = '/programs';

/** The controller's record of the tasks it filed: its file in the store. */
const recordFile = (home: string) => path.join(home, 'programs.json');

/** The ids the controller filed, or none where it kept no record or one that does not read as a list of ids. */
const filedIds = (home: string) => {
  try {
    return Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Array(Schema.String)))(fs.readFileSync(recordFile(home), 'utf8'));
  } catch {
    return [];
  }
};

/**
 * The record, written whole: a daemon killed while it writes leaves the one before, never an empty one, which would forget the tasks it
 * filed and leave their processes running beside their successors.
 */
const recorded = (home: string, ids: readonly string[]) => {
  writeWhole(recordFile(home), `${JSON.stringify(ids, null, 2)}\n`);
};

/**
 * A program's task as the engine is asked to file it: the program harness, long-lived, its line run by the shell in the factory's tree,
 * its stdout and stderr one stream, the tools folder and the daemon's own bin first on its path, the factory's name and carried files,
 * the program's state folder and its session token named as a secret the engine gives it, and the memory a program asks
 * (`PROGRAM_RESOURCES`) in place of a session's defaults, at a priority above every step and check (`PROGRAM_PRIORITY`). Where an api
 * ticks the store, its url too, as `NEMIA_SERVER`, so a program reaches the api without a CLI.
 * @param factory The factory's name.
 * @param name The program's name.
 * @param tree The folder the factory runs from.
 * @param program The program as the template declares it.
 * @param home The store's root folder.
 * @param server The url of the api ticking the store, or undefined where none does.
 */
const programFiling = (factory: string, name: string, tree: string, program: Program, home: string, server: string | undefined) => {
  const bin = ownBin();
  const base = {
    PATH: bin === undefined ? process.env.PATH : `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
    ...(server === undefined ? {} : { NEMIA_SERVER: server }),
    [STATE_DIRECTORY]: programStateDir(home, factory, name),
  };
  return {
    harness: PROGRAM_HARNESS,
    restartPolicy: 'Always',
    priority: PROGRAM_PRIORITY,
    brief: `program ${name} of ${factory}: ${program.run}`,
    cwd: tree,
    resources: PROGRAM_RESOURCES,
    config: {
      command: ['sh', '-c', `exec 2>&1\n${program.run}`],
      env: needsEnv(home, base, { factory, carriedFiles: path.join(tree, 'workflows', CARRIED_FOLDER) }),
      secretEnv: { [SESSION_TOKEN]: SESSION_SECRET },
    },
  } satisfies Omit<Parameters<Engine['file']>[0], 'id'>;
};

/** A program a factory declares, with what its task is filed with and the id that filing is held under. */
export type Declared = {
  readonly id: string;
  readonly name: string;
  readonly factory: string;
  readonly program: Program;
  readonly filing: ReturnType<typeof programFiling>;
};

/**
 * Every program the listed factories declare, each with what its task is filed with and its id (`programTaskId`): a factory with no
 * tree, or none declared, gives none, and a factory the listing could not read gives none.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root folder, whose tools folder and own variables a program's environment holds.
 */
export const declaredPrograms = (listing: readonly FactoryListing[], home: string) => {
  const server = apiUrlOn(home);
  return listing.flatMap((f) => {
    if ('error' in f || f.tree === undefined || f.programs === undefined) return [];
    const { tree, programs, name, generation } = f;
    return Object.entries(programs).map(([program, one]) => {
      const filing = programFiling(name, program, tree, one, home, server);
      return {
        id: programTaskId(name, program, filing, one, generation),
        name: program,
        factory: name,
        program: one,
        filing,
      } satisfies Declared;
    });
  });
};

/** The program's token for its task `id`, minted through the token door: in its factory, no run's, live while its task is unsettled. */
const programToken = (d: Declared) =>
  Effect.flatMap(TokenDoor, (door) =>
    door.tokens.mint({
      agent: d.name,
      holds: 'program',
      factory: d.factory,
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
export const heldOfView = (view: {
  readonly state: ProgramHeld;
  readonly admission?: 'queued' | 'admitted' | undefined;
  readonly waits?: HeldBack | undefined;
}) =>
  ({
    ...view.state,
    admission: view.admission,
    words: view.waits === undefined ? undefined : admissionWords(view.waits),
  }) satisfies ProgramHeld;

/**
 * The id the program filed as the task `id`, run from `cwd`, is declared under now, or undefined where it is declared no more. Two
 * programs may spell one name (`a` of `mill-b`, `b-a` of `mill`), so the one run from that folder is taken first.
 */
const successorOf = (declared: readonly Declared[], id: string, cwd: string) => {
  const named = declared.filter((d) => isProgramTaskOf(d.factory, d.name, id));
  return (named.find((d) => d.filing.cwd === cwd) ?? named[0])?.id;
};

/** The engine's view of the tasks `ids`, each with the id its program is declared under now; a task it holds none under left out. */
const heldOf = (e: Engine, ids: readonly string[], declared: readonly Declared[]) =>
  Effect.gen(function* () {
    const held: FiledProgram[] = [];
    for (const id of ids) {
      const { state } = yield* asked('view', e.view(id));
      if (!state.filedAt) continue;
      const successor = successorOf(declared, id, state.cwd);
      const stood = { id, settled: Boolean(state.settled), stopRequested: Boolean(state.stopRequested) };
      held.push(successor === undefined ? stood : { ...stood, successor });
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
 * One beat over the programs `declared`: the tasks of the record and those declared read off the engine (a program restored has left the
 * record and may still have its stopped task there), each task owed filed (its id recorded first, so a filing that fails is tried again
 * under the same id; a stopped one forgotten first, its state folder made) and each owed a stop asked, and the
 * engine woken where any was (`PROGRAMS_MOVED`). Answers what was owed: what to file and what to stop.
 * @param declared The programs the factories' templates declare now (`declaredPrograms`).
 */
export const programsBeat = Effect.fn('programsBeat')(function* (declared: readonly Declared[]) {
  const home = yield* StoreRoot;
  const e = yield* EngineService;
  const ids = filedIds(home);
  const held = yield* heldOf(e, [...new Set([...ids, ...declared.map((d) => d.id)])], declared);
  const due = programsDue(
    declared.map((d) => d.id),
    held,
  );
  recorded(home, [
    ...new Set([...ids.filter((id) => declared.some((d) => d.id === id) || held.some((h) => h.id === id && !h.settled)), ...due.file]),
  ]);
  for (const id of due.file) {
    const d = declared.find((one) => one.id === id);
    if (d !== undefined && (!held.some((h) => h.id === id) || (yield* forgotten(e, id)))) {
      yield* Effect.sync(() => programStateMade(home, d.factory, d.name));
      yield* programToken(d);
      yield* asked('file', e.file({ id: d.id, ...d.filing }));
    }
  }
  for (const h of held.filter((one) => one.settled && !one.stopRequested && declared.some((d) => d.id === one.id)))
    yield* Effect.logWarning(programDownMessage(h.id, false));
  for (const id of due.stop) yield* asked('stop', e.stop(id).pipe(Effect.catchTag('StopRefused', () => Effect.void)));
  if (due.file.length + due.stop.length > 0) yield* writesPublished([PROGRAMS_MOVED]);
  return due;
});

/** One beat: the programs declared read, then `programsBeat` over them. */
export const programsOnce = Effect.fn('programsOnce')(function* () {
  const home = yield* StoreRoot;
  return yield* programsBeat(declaredPrograms(yield* listedAt(home), home));
});

/**
 * The id a reader finds the task of a declared program under, off the controller's record (`programs.json`): the program's own id where
 * the record holds it, otherwise the last id the record holds of the same factory and program (`isProgramTaskOf`), which the controller
 * filed from its own process's environment where the reader's differs (an api started with `--no-tick` beside the daemon), and otherwise
 * the program's own id, under which no task is filed yet.
 * @param home The store's root folder, whose record is read once.
 */
export const filedIdOf = (home: string) => {
  const ids = filedIds(home);
  return (d: Declared) => (ids.includes(d.id) ? d.id : (ids.filter((id) => isProgramTaskOf(d.factory, d.name, id)).at(-1) ?? d.id));
};

/**
 * Where each of the programs `declared` stands, by the factory's name: its phase, read off the engine's task under the id the controller
 * filed it by (`filedIdOf`), as the controller reads it (`programStatus`).
 * @param e The engine the programs' tasks are read from.
 * @param home The store's root folder.
 * @param declared The programs the factories declare (`declaredPrograms`).
 */
export const standingOf = Effect.fn('standingOf')(function* (e: Engine, home: string, declared: readonly Declared[]) {
  const standing = new Map<string, ProgramStanding[]>();
  const idOf = filedIdOf(home);
  for (const d of declared) {
    const id = idOf(d);
    const view = yield* asked('view', e.view(id));
    const status = programStatus(heldOfView(view), id);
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
