/**
 * The programs a factory's template declares (`programs/<name>/program.yaml`), as the daemon keeps them: a task of the program harness
 * (the runtime's command harness under a name of its own, in a pool no session ceiling bounds), long-lived (`restartPolicy:
 * 'Always'`), which the runtime restarts when its process ends: one for each factory and program, or, for a program that says it is
 * `shared`, one for every factory that runs the same.
 * What is pure of that: the task's id, which says what it runs, and what a beat serves, files and stops, proved by
 * `contracts/programs-kept.contract.ts`.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import type { ProgramsDueOf, StillLeavingOf } from '../../contracts/programs-kept.contract.ts';
import type { Program as ProgramObject } from 'objects';
import type { ProgramRestartOf } from '../../contracts/program-restart.contract.ts';
import type { ProgramHeld, ProgramStatusOf } from '../../contracts/program-status.contract.ts';
import type { Program } from '../factory/factory.ts';

/**
 * What every program's task asks of the machine's memory, a container's `resources`: a request near what a program's node process holds
 * at rest (about 90 MB; about 230 MB for the moment it starts), so admission counts it at that and not at a session's default ask
 * (`WF_MEMORY_REQUEST`), and no limit of its own, so it runs under the engine's default limit (`WF_MEMORY_LIMIT`, `runsUnder`) as a
 * LimitRange's default lands, or bare on a host with none: a program's peak is what it runs (a factory's install of its dependencies,
 * say), which no fixed limit here knows. Sessions and checks keep the engine's defaults.
 */
export const PROGRAM_RESOURCES = { requests: { memory: '128Mi' } } as const;

/**
 * The harness every program's task is filed on: the runtime's command harness under a name of its own, whose pool the engine gives no
 * ceiling (`ceilingOf`, runtime-client.ts), so a program, which never ends, never waits behind another for a slot nor takes one a
 * script condition or a fix waits for. Its memory is still counted.
 */
export const PROGRAM_HARNESS = 'program';

/** The id every program's task begins with, which the record of the controller and a person's `nemia get runs` tell it by. */
export const PROGRAM_PREFIX = 'program-';

/**
 * The PATH a program is given: the daemon's own, after the folder of its own bin, so a program types the commands of the Nemia that runs
 * it; and last the folder of the bubblewrap its install carries, so a program that walls what it runs finds one on a machine that has none.
 * @param bin The folder of the daemon's own bin, or undefined where it has none.
 * @param daemon The PATH the daemon has, or undefined where it has none.
 * @param wall The bubblewrap the install carries, or undefined where it carries none.
 */
export const programPath = (bin: string | undefined, daemon: string | undefined, wall: string | undefined) => {
  const folders = [bin, daemon, wall && path.dirname(wall)].filter(Boolean);
  return folders.length > 0 ? folders.join(path.delimiter) : undefined;
};

/**
 * A value's JSON with each object's keys in order, so two filings that differ only in the order their fields were written read alike.
 * @param value The value to write.
 */
const canonicalJson = (value: unknown) =>
  JSON.stringify(value, (_key, one: unknown) =>
    one !== null && typeof one === 'object' && !Array.isArray(one)
      ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : one,
  );

/**
 * The id of the task that runs a program of `factory`: the factory's name, the program's, and a digest of everything its task is filed
 * with (`filing`: its harness, its ask, its brief, its folder, its command, its environment and the secrets it is given by name), the
 * conditions it writes, the events it listens to, the factory's generation and the names let through to it (`passed`), so a program whose
 * declaration, factory, filing or environment changed is a new task and the old one is stopped: a daemon upgraded to file a program another
 * way refiles every program already running under the old way.
 * @param factory The factory's name.
 * @param name The program's name.
 * @param filing The task as the engine is asked to file it, its id aside.
 * @param program The program as the template declares it, whose conditions and events the digest reads.
 * @param generation The factory's generation, or undefined where its file holds none.
 * @param passed The names of the daemon's variables let through to it (`namesPassed`), in order.
 */
export const programTaskId = (
  factory: string,
  name: string,
  filing: unknown,
  program: Pick<Program, 'writes' | 'listens'>,
  generation: number | undefined,
  passed: readonly string[],
) => {
  const digest = createHash('sha256')
    .update(canonicalJson([filing, program.writes, program.listens ?? [], generation ?? 1, passed]))
    .digest('hex')
    .slice(0, 8);
  return `${PROGRAM_PREFIX}${factory}-${name}-${digest}`;
};

/**
 * The id of the task that runs a shared program for every factory whose program is the same: the program's name, and a digest of what it
 * runs, its declaration, its carried files, what its process is given and the names let through to it. No factory is in it, nor the task's
 * own folder, so a factory that joins or leaves moves nobody else.
 * @param name The program's name.
 * @param filing What the task is filed with but the paths of its own folder, which its id names.
 * @param program The program as the template declares it.
 * @param carried The digest of the carried files it runs from.
 * @param passed The names of the daemon's variables let through to it (`namesPassed`), in order.
 */
export const sharedTaskId = (name: string, filing: unknown, program: Program, carried: string, passed: readonly string[]) =>
  `${PROGRAM_PREFIX}${name}-${createHash('sha256')
    .update(canonicalJson([filing, program, carried, passed]))
    .digest('hex')
    .slice(0, 8)}`;

/**
 * A program of a factory, as one process at a time may work for it.
 * @param factory The factory's name.
 * @param program The program's name.
 */
export const claimOf = (factory: string, program: string) => `${factory}/${program}`;

/**
 * What a beat does: each declared claim is served by the task it is declared under, but while another that has not ended may still work for
 * it, or while a key it names has no value and no process of it runs; a task that serves one and is not held, or ended on request or given
 * a value since, is filed; a live one nobody declares is asked to stop. Any other task that settled is not filed again under its id.
 * @param declared The claims the factories declare now, each with the id of the task that is to serve it, and whether it awaits a value.
 * @param filed The tasks of programs the engine holds, each with the claims it may still work for.
 */
export const programsDue: ProgramsDueOf = (declared, filed) => {
  const serve = declared.filter(
    (d) =>
      !filed.some((f) => f.id !== d.id && !f.settled && f.holds.includes(d.claim)) &&
      !(d.awaits && !filed.some((f) => f.id === d.id && !f.settled)),
  );
  return {
    serve,
    file: serve.filter((s) => !filed.some((f) => f.id === s.id && !(f.settled && (f.stopRequested || f.valueSet)))).map((s) => s.id),
    stop: filed.filter((f) => !f.settled && !f.stopRequested && !declared.some((d) => d.id === f.id)).map((f) => f.id),
  };
};

/**
 * What a person's asking to start a program again does to its task.
 * @param task Where its task stands, and whether it awaits a value.
 */
export const programRestart: ProgramRestartOf = (task) => {
  if (!task.filed || task.stopRequested) return 'Nothing';
  if (task.settled) return task.awaits ? 'Nothing' : 'Forget';
  return task.awaits ? 'SecretAwaited' : 'Stop';
};

/**
 * Whether `id` is written as `programTaskId` writes the id of any factory's program: its prefix, a name and a digest's eight hex
 * characters. A run may be named so too, so a caller that acts on the task asks besides that it is long-lived, which no step of a run is.
 * @param id The task's id.
 */
export const isProgramTask = (id: string) => id.startsWith(PROGRAM_PREFIX) && /^.+-[0-9a-f]{8}$/.test(id.slice(PROGRAM_PREFIX.length));

/**
 * The factories a shared task was told to leave and may still work for: all of them until it answers the last telling, then those it names.
 * @param told What it was last told.
 * @param said What it says, null where it said nothing that reads.
 */
export const stillLeaving: StillLeavingOf = (told, said) =>
  told.leaving.filter((f) => said === null || said.observedGeneration !== told.generation || said.factories.includes(f));

/** A task the controller keeps, as its record says it (`record.store.ts`). */
type Kept = {
  readonly id: string;
  readonly program: string;
  readonly shared: boolean;
  readonly generation: number;
  readonly factories: readonly string[];
  readonly leaving: readonly string[];
};

/**
 * The tasks the controller keeps after a beat: each that serves a program, and each that has not ended. The factories a task no longer
 * serves are those it was told to leave, until it has settled or, a shared one, says it left; its telling's number goes up exactly where
 * the factories it serves changed.
 * @param before The tasks kept before the beat.
 * @param held The tasks the engine holds, each with the factories it was told to leave and may still work for.
 * @param served The programs served from this beat on, each with its task, and its carried files where factories share it.
 */
export const keptAfter = (
  before: readonly Kept[],
  held: readonly { readonly id: string; readonly settled: boolean; readonly leaving: readonly string[] }[],
  served: readonly { readonly id: string; readonly name: string; readonly factory: string; readonly carried?: unknown }[],
) =>
  [...new Set([...before, ...served].map((one) => one.id))].flatMap((id) => {
    const was = before.find((one) => one.id === id);
    const task = held.find((one) => one.id === id);
    const mine = served.filter((one) => one.id === id);
    const [first] = mine;
    const factories = mine.map((one) => one.factory).sort();
    const live = task !== undefined && !task.settled;
    if (!live && first === undefined) return [];
    const left = live ? [...task.leaving, ...(was?.factories ?? [])] : [];
    const same = was !== undefined && was.factories.length === factories.length && was.factories.every((one, i) => one === factories[i]);
    return [
      {
        id,
        program: first?.name ?? was?.program ?? '',
        shared: first === undefined ? was?.shared === true : first.carried !== undefined,
        generation: was === undefined ? 1 : same ? was.generation : was.generation + 1,
        factories,
        leaving: [...new Set(left)].filter((one) => !factories.includes(one)),
      } satisfies Kept,
    ];
  });

export type { ProgramHeld } from '../../contracts/program-status.contract.ts';

/** The status of a factory's program, as its object carries it. */
type ProgramStatus = NonNullable<ProgramObject['status']>;

/**
 * What a person reads of a program whose task the runtime settled with no stop asked: that it will not be started again by itself, and
 * what to type so it runs.
 * @param id The program's task id.
 */
export const programDownMessage = (id: string) =>
  `The program task ${id} is down and the runtime will not restart it: read its log, then nemia programs restart <factory> <program>. Where its command is at fault, change its \`run:\` in programs/<name>/program.yaml and apply the template again (nemia factory upgrade).`;

/**
 * Where a factory's program runs, read off its task: Pending where the engine holds none filed, Waiting where a stop was asked of it, since
 * the daemon files it again once it ended, or where its turn is not admitted and started yet (its `message` says why, `since` the
 * filing), Down where the runtime settled it with no stop asked (its `message` says what to type), and Running otherwise, its restarts the
 * attempts after the first and `since` the start of the latest. Proved by `contracts/program-status.contract.ts`.
 * @param held The program's task as the engine holds it, or undefined where it holds none.
 * @param id The task's id, which the message of a Down program names.
 */
export const programStatus: ProgramStatusOf = (held: ProgramHeld | undefined, id: string) => {
  if (held?.filedAt === undefined) return { phase: 'Pending', restarts: 0 } satisfies ProgramStatus;
  const last = held.attempts.at(-1);
  const restarts = Math.max(0, held.attempts.length - 1);
  if (held.stopRequested === true)
    return {
      phase: 'Waiting',
      restarts,
      message: `it was asked to stop: the daemon starts it again within seconds of its process ending (nemia up keeps it).`,
    } satisfies ProgramStatus;
  if (held.settled === null && held.admission !== undefined) {
    const message =
      held.words !== undefined
        ? held.words
        : held.admission === 'admitted'
          ? 'admitted: it starts on the next pass'
          : 'queued: no pass has judged it yet';
    return { phase: 'Waiting', restarts, since: held.filedAt, message } satisfies ProgramStatus;
  }
  if (held.settled === null) return { phase: 'Running', restarts, since: last?.startedAt ?? held.filedAt } satisfies ProgramStatus;
  return {
    phase: 'Down',
    restarts,
    since: last?.endedAt ?? last?.startedAt ?? held.filedAt,
    message: programDownMessage(id),
  } satisfies ProgramStatus;
};

/**
 * Where a program stands while the task that ran it before has not ended its work for the factory: Waiting, on that task.
 * @param id The task it waits on.
 */
export const programWaitsOn = (id: string) =>
  ({
    phase: 'Waiting',
    restarts: 0,
    message: `It starts once the program task ${id}, which ran it before, has ended its work for this factory: what that one is doing is in the program's log.`,
  }) satisfies ProgramStatus;

/**
 * Where a program stands while the shared task that is to run it does not serve its factory, whether or not it is filed: Waiting,
 * saying where the reason is read.
 * @param id The shared task.
 */
export const programServedLater = (id: string) =>
  ({
    phase: 'Waiting',
    restarts: 0,
    message: `The program task ${id} does not serve this factory yet. It does within seconds; where it does not, the daemon's log says why: nemia daemon log.`,
  }) satisfies ProgramStatus;

/**
 * Where a program with no process of its own stands while a key it names has no value: Waiting, on what to set.
 * @param said What it waits for, a line for each key, with the command that sets it.
 */
export const programAwaiting = (said: readonly string[]) =>
  ({ phase: 'Waiting', restarts: 0, message: said.join('; ') }) satisfies ProgramStatus;

/**
 * What a program's object says as its spec, of a program as its factory or its template declares it. Pure.
 * @param program The line it runs, the variables it is given, a key of a Secret as it is written, whether factories share it, the
 * conditions it writes, the states it gives them, the events it listens to and the duties it takes.
 */
export const programSpecOf = (program: Program) =>
  ({
    run: program.run,
    ...(program.env === undefined ? {} : { env: program.env }),
    ...(program.shared === true ? { shared: true } : {}),
    writes: [...program.writes],
    ...(program.states === undefined ? {} : { states: program.states }),
    ...(program.listens === undefined ? {} : { listens: program.listens }),
    duties: (program.duties ?? []).map((duty) => ({ ...duty })),
  }) satisfies ProgramObject['spec'];

/**
 * Where a factory's program runs (`programStatus`), read off its task at each look.
 * @public
 */
export type ProgramPhase = ProgramStatus['phase'];

/** A factory's program as a waiting step reads it: its name, the conditions it writes and the phase of its task. */
export type ProgramStanding = {
  readonly name: string;
  readonly writes: readonly string[];
  readonly phase: ProgramPhase;
  readonly message?: string | undefined;
};

/** The program that writes a condition and where its task stands, or null where no program of the run's factory writes it. */
export type ConditionWriter = {
  readonly program: string;
  readonly phase: ProgramPhase;
  readonly message?: string | undefined;
} | null;

/**
 * Who writes each condition of a factory, off its programs' standing: the first program that names it.
 * @param programs The factory's programs and where their tasks stand.
 */
export const writerOfIn = (programs: readonly ProgramStanding[]) => (condition: string) => {
  const found = programs.find((p) => p.writes.includes(condition));
  return (
    found === undefined
      ? null
      : { program: found.name, phase: found.phase, ...(found.message === undefined ? {} : { message: found.message }) }
  ) satisfies ConditionWriter;
};
