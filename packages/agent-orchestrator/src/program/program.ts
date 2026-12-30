/**
 * The programs a factory's template declares (`programs/<name>/program.yaml`), as the daemon keeps them: a task of the program harness
 * (the runtime's command harness under a name of its own, in a pool no session ceiling bounds), long-lived (`restartPolicy:
 * 'Always'`), one for each factory and program, which the runtime restarts when its process ends.
 * What is pure of that: the task's id, which says what it runs, and what a beat files and stops, proved by
 * `contracts/programs-due.contract.ts`.
 */
import { createHash } from 'node:crypto';
import type { ProgramsDueOf } from '../../contracts/programs-due.contract.ts';
import type { Program as ProgramObject } from 'objects';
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
 * conditions it writes, the events it listens to and the factory's generation, so a program whose declaration, factory or filing changed
 * is a new task and the old one is stopped: a daemon upgraded to file a program another way refiles every program already running under
 * the old way.
 * @param factory The factory's name.
 * @param name The program's name.
 * @param filing The task as the engine is asked to file it, its id aside.
 * @param program The program as the template declares it, whose conditions and events the digest reads.
 * @param generation The factory's generation, or undefined where its file holds none.
 */
export const programTaskId = (
  factory: string,
  name: string,
  filing: unknown,
  program: Pick<Program, 'writes' | 'listens'>,
  generation: number | undefined,
) => {
  const digest = createHash('sha256')
    .update(canonicalJson([filing, program.writes, program.listens ?? [], generation ?? 1]))
    .digest('hex')
    .slice(0, 8);
  return `${PROGRAM_PREFIX}${factory}-${name}-${digest}`;
};

/**
 * Whether `id` is the id of a task of the program `name` of `factory`, filed from any filing: its prefix and a digest's eight hex
 * characters, as `programTaskId` writes it.
 * @param factory The factory's name.
 * @param name The program's name.
 * @param id The task's id.
 */
export const isProgramTaskOf = (factory: string, name: string, id: string) => {
  const head = `${PROGRAM_PREFIX}${factory}-${name}-`;
  return id.startsWith(head) && /^[0-9a-f]{8}$/.test(id.slice(head.length));
};

/**
 * Whether `id` is written as `programTaskId` writes the id of any factory's program: its prefix, a name and a digest's eight hex
 * characters. A run may be named so too, so a caller that acts on the task asks besides that it is long-lived, which no step of a run is.
 * @param id The task's id.
 */
export const isProgramTask = (id: string) => id.startsWith(PROGRAM_PREFIX) && /^.+-[0-9a-f]{8}$/.test(id.slice(PROGRAM_PREFIX.length));

/**
 * What a beat does: each declared id the engine holds no task under is filed, and so is one whose task settled after a stop was asked of
 * it, but none while the task its program was filed as before has not ended, since both would write its state folder; each live task the
 * engine holds whose id is no longer declared is asked to stop. A task that settled with no stop asked is not filed again under its id.
 * @param declared The ids the factories' templates declare now.
 * @param filed The tasks of programs the engine holds.
 */
export const programsDue: ProgramsDueOf = (declared, filed) => ({
  file: declared.filter((id) => !filed.some((f) => (f.id === id ? !(f.settled && f.stopRequested) : f.successor === id && !f.settled))),
  stop: filed.filter((f) => !f.settled && !f.stopRequested && !declared.some((id) => id === f.id)).map((f) => f.id),
});

export type { ProgramHeld } from '../../contracts/program-status.contract.ts';

/** The status of a factory's program, as its object carries it. */
type ProgramStatus = NonNullable<ProgramObject['status']>;

/**
 * What a person reads of a program whose task the runtime settled: where a stop was asked of it, that the daemon files it again
 * (`programsDue`); otherwise that it will not be started again, and what to type so it runs.
 * @param id The program's task id.
 * @param stopRequested Whether a stop was asked of the task before it settled.
 */
export const programDownMessage = (id: string, stopRequested: boolean) =>
  stopRequested
    ? `The program task ${id} was stopped on request: the daemon files it again within seconds (nemia up keeps it).`
    : `The program task ${id} is down and the runtime will not restart it: change its \`run:\` in programs/<name>/program.yaml and apply the template again (nemia factory upgrade).`;

/**
 * Where a factory's program runs, read off its task: Pending where the engine holds none filed, Down where the runtime settled it (its
 * `message` says what to type, or that the daemon files it again), Waiting where its turn is not admitted and started yet (its
 * `message` says why, `since` the filing), and Running otherwise, its restarts the attempts after the first and `since` the start of
 * the latest. Proved by `contracts/program-status.contract.ts`.
 * @param held The program's task as the engine holds it, or undefined where it holds none.
 * @param id The task's id, which the message of a Down program names.
 */
export const programStatus: ProgramStatusOf = (held: ProgramHeld | undefined, id: string) => {
  if (held?.filedAt === undefined) return { phase: 'Pending', restarts: 0 } satisfies ProgramStatus;
  const last = held.attempts.at(-1);
  const restarts = Math.max(0, held.attempts.length - 1);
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
    message: programDownMessage(id, held.stopRequested === true),
  } satisfies ProgramStatus;
};

/**
 * What a program's object says as its spec, of a program as its factory or its template declares it. Pure.
 * @param program The line it runs, the conditions it writes, the states it gives them, the events it listens to and the duties it takes.
 */
export const programSpecOf = (program: Program) =>
  ({
    run: program.run,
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
