/**
 * What the programs' controller does on a beat (agent-orchestrator, src/program/program.ts): from the programs the factories declare now
 * and the tasks of programs the engine holds, which task serves each, which to file and which to stop (`programsDue`), and which
 * factories a task it told to leave still works for (`stillLeaving`). Level-triggered: it reads all of it on every beat and carries
 * nothing between beats, as a Deployment's controller reconciles its Pods.
 *
 * A claim is one program of one factory, `<factory>/<program>`: what one process at a time may work for, since two would write its state
 * folder and do its work twice. Each claim is declared under one task's id. The id of a program that is not shared is derived from its
 * factory, its filing and the factory's generation, so the task has that claim alone; the id of a shared one from what it runs (its
 * declaration and its carried files), so every factory whose program is the same is a claim of one task, which its factories join and
 * leave while it runs.
 *
 * A claim moves from a task to another as a ReadWriteOnce volume moves between nodes: attached to the second once the first let it go. A
 * task lets go of its claims by ending, and a shared one of a single claim by saying it left (`stillLeaving`). Restarting a program whose
 * process ended is the runtime's (`restartPolicy: 'Always'`), never this controller's. A task that settled after a stop was asked of it is
 * filed again where its id is declared again; one the runtime settled with no stop asked is not, or it would be filed on every beat: it is
 * said down until its declaration changes.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A program of a factory as it is declared now: its claim, and the id of the task that is to serve it. */
export type DeclaredClaim = { readonly id: string; readonly claim: string };

/**
 * A program's task as the engine holds it: its id, whether it settled, whether a stop was asked of it, and the claims it may still work
 * for: those it serves and those it was told to leave and has not said it left.
 */
export type FiledProgram = {
  readonly id: string;
  readonly settled: boolean;
  readonly stopRequested: boolean;
  readonly holds: readonly string[];
};

/**
 * What the beat does: the claims served from now on, each by its task; the ids it files, one named again for each claim it serves, which
 * the controller files once; and the ids it asks to stop.
 */
export type ProgramsDue = {
  readonly serve: readonly DeclaredClaim[];
  readonly file: readonly string[];
  readonly stop: readonly string[];
};

/** Whether the engine holds a task under `id` that keeps it from being filed: any but one that ended on request. */
const heldAs = (filed: readonly FiledProgram[], id: string) => filed.some((f) => f.id === id && !(f.settled && f.stopRequested));

/** Whether a task other than the one `d` is declared under has not ended and may still work for its claim. */
const heldElsewhere = (filed: readonly FiledProgram[], d: DeclaredClaim) =>
  filed.some((f) => f.id !== d.id && !f.settled && f.holds.includes(d.claim));

/** Whether `serve` gives the claim of `d` to the task it is declared under. */
const serves = (serve: readonly DeclaredClaim[], d: DeclaredClaim) => serve.some((s) => s.id === d.id && s.claim === d.claim);

/** Whether the task `f` still runs, or will run again, and nobody asked it to stop. */
const live = (f: FiledProgram) => !f.settled && !f.stopRequested;

const programsDueSpec = spec<(declared: readonly DeclaredClaim[], filed: readonly FiledProgram[]) => ProgramsDue>({
  /** Each claim is declared once, and the engine holds each id once. */
  requires: ({ input: [declared, filed] }) =>
    declared.every((a, i) => declared.every((b, j) => i === j || a.claim !== b.claim)) &&
    filed.every((a, i) => filed.every((b, j) => i === j || a.id !== b.id)),
  ensures: {
    servesOnlyWhatIsDeclared: {
      description: 'A claim is served only by the task it is declared under now, so by one task',
      condition: ({ input: [declared], output }) => output.serve.every((s) => serves(declared, s)),
    },
    neverServedByTwo: {
      description: 'A claim is never served while another task that has not ended may still work for it',
      condition: ({ input: [, filed], output }) => output.serve.every((s) => !heldElsewhere(filed, s)),
    },
    servesEveryOther: {
      description: 'A declared claim no other task may still work for is served on this beat, whatever the other factories of its task do',
      condition: ({ input: [declared, filed], output }) => declared.every((d) => heldElsewhere(filed, d) || serves(output.serve, d)),
    },
    filesOnlyWhatServes: {
      description: 'A task is filed only where it serves a claim and the engine holds none under its id but one that ended on request',
      condition: ({ input: [, filed], output }) => output.file.every((id) => output.serve.some((s) => s.id === id) && !heldAs(filed, id)),
    },
    filesEveryOther: {
      description: 'A task that serves a claim and is not held is filed on this beat',
      condition: ({ input: [, filed], output }) => output.serve.every((s) => heldAs(filed, s.id) || output.file.includes(s.id)),
    },
    stopsWhatNobodyDeclares: {
      description: 'A live task is asked to stop exactly when no claim is declared under its id: one factory that leaves stops nobody else',
      condition: ({ input: [declared, filed], output }) =>
        output.stop.every((id) => filed.some((f) => f.id === id && live(f)) && !declared.some((d) => d.id === id)) &&
        filed.every((f) => !live(f) || declared.some((d) => d.id === f.id) || output.stop.includes(f.id)),
    },
  },
});

/** `programsDue`'s type, which `src/program/program.ts` takes. */
export type ProgramsDueOf = Implementation<typeof programsDueSpec>;

/** What a shared task was last told: the number of the telling, and the factories told to leave that had not said they left. */
export type ToldFactories = { readonly generation: number; readonly leaving: readonly string[] };

/** What a shared task says: the last telling it acted on, and the factories it works for, one still ending its work included. */
export type SaidFactories = { readonly observedGeneration: number; readonly factories: readonly string[] };

const stillLeavingSpec = spec<(told: ToldFactories, said: SaidFactories | null) => readonly string[]>({
  ensures: {
    leftOnlyOnceItSaysSo: {
      description: 'A factory told to leave is let go only by a word that answers the last telling and does not name it',
      condition: ({ input: [told, said], output }) =>
        told.leaving.every(
          (f) => output.includes(f) || (said !== null && said.observedGeneration === told.generation && !said.factories.includes(f)),
        ),
    },
    letGoOnceItSaysSo: {
      description: 'A factory the task says it left, in answer to the last telling, is held no more, and no factory not told to leave is',
      condition: ({ input: [told, said], output }) =>
        output.every(
          (f) => told.leaving.includes(f) && (said === null || said.observedGeneration !== told.generation || said.factories.includes(f)),
        ),
    },
  },
});

/** `stillLeaving`'s type, which `src/program/program.ts` takes. */
export type StillLeavingOf = Implementation<typeof stillLeavingSpec>;
