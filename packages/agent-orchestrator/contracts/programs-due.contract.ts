/**
 * What the programs' controller does on a beat (agent-orchestrator, src/program/program.ts, `programsDue`): from the tasks the
 * factories' templates declare now and the tasks of programs the engine holds, which to file and which to stop. Level-triggered: it
 * reads both on every beat and carries nothing between beats, as a Deployment's controller reconciles its Pods.
 *
 * A declared task's id is derived from its factory, its program's name and a digest of everything it is filed with (its command,
 * environment, secrets, folder, harness and ask), the conditions it writes and the factory's generation, so a program whose declaration,
 * factory or filing changed is a new id: the old one is stopped, and the new one filed once the old one has ended, as a Deployment told to
 * recreate its Pods does, since both would write the one state folder a program keeps across an upgrade. Restarting a program whose
 * process ended is the runtime's (`restartPolicy: 'Always'`), never this controller's. A task that settled after a stop was asked of it
 * is filed again where its id is declared again (a downgrade and the upgrade back, a program removed and restored); one the runtime
 * settled with no stop asked (its spawn refused) is not, or it would be filed on every beat: it is said down until its declaration
 * changes.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A program's task as the engine holds it: its id, whether it settled, whether a stop was asked of it, and its `successor`, the id its
 * factory's program of the same name is declared under now; absent where none is declared.
 */
export type FiledProgram = {
  readonly id: string;
  readonly settled: boolean;
  readonly stopRequested: boolean;
  readonly successor?: string;
};

/** What the beat does: the ids it files, and the ids it asks to stop. */
export type ProgramsDue = { readonly file: readonly string[]; readonly stop: readonly string[] };

/** Whether `ids` holds `id`. */
const holds = (ids: readonly string[], id: string) => ids.some((one) => one === id);

/** Whether the task `f` settled after a stop was asked of it: it ended on request, not by itself. */
const stopped = (f: FiledProgram) => f.settled && f.stopRequested;

/** Whether the engine holds a task under `id` that keeps it from being filed: any but one that ended on request. */
const heldAs = (filed: readonly FiledProgram[], id: string) => filed.some((f) => f.id === id && !stopped(f));

/** Whether a task of the program declared under `id`, filed under another id, has not ended yet: it still writes the program's state. */
const outlived = (filed: readonly FiledProgram[], id: string) => filed.some((f) => f.successor === id && f.id !== id && !f.settled);

/** Whether the task `f` still runs, or will run again, and nobody asked it to stop. */
const live = (f: FiledProgram) => !f.settled && !f.stopRequested;

const programsDueSpec = spec<(declared: readonly string[], filed: readonly FiledProgram[]) => ProgramsDue>({
  /** Each id is declared once, and the engine holds each id once. */
  requires: ({ input: [declared, filed] }) =>
    declared.every((a, i) => declared.every((b, j) => i === j || a !== b)) &&
    filed.every((a, i) => filed.every((b, j) => i === j || a.id !== b.id)),
  ensures: {
    filesOnlyWhatIsDeclaredAndNotHeld: {
      description: 'A program is filed only where it is declared and the engine holds no task under its id but one that ended on request',
      condition: ({ input: [declared, filed], output }) => output.file.every((id) => holds(declared, id) && !heldAs(filed, id)),
    },
    neverBesideItsPredecessor: {
      description:
        'A program is never filed while the task it was filed as before has not ended, so one process at a time writes its state',
      condition: ({ input: [, filed], output }) => output.file.every((id) => !outlived(filed, id)),
    },
    filesEveryOther: {
      description: 'A declared program that is not held, and whose former task has ended, is filed on this beat',
      condition: ({ input: [declared, filed], output }) =>
        declared.every((id) => heldAs(filed, id) || outlived(filed, id) || holds(output.file, id)),
    },
    stopsWhatIsNoLongerDeclared: {
      description:
        'A live program task is asked to stop exactly when its id is no longer declared: its factory went, or its declaration changed',
      condition: ({ input: [declared, filed], output }) =>
        output.stop.every((id) => filed.some((f) => f.id === id && live(f)) && !holds(declared, id)) &&
        filed.every((f) => !live(f) || holds(declared, f.id) || holds(output.stop, f.id)),
    },
  },
});

/** `programsDue`'s type, which `src/program/program.ts` takes. */
export type ProgramsDueOf = Implementation<typeof programsDueSpec>;
