/**
 * Where a factory's program stands, as `nemia get programs` and the board read it (agent-orchestrator, src/program/program.ts,
 * `programStatus`), off the program's task as the engine holds it: Pending before it is filed, Waiting while the runtime has not
 * admitted its first turn (its view's `admission`, with why: a slot, memory, or the store paused) or once a stop was asked of it, since the
 * controller files it again when it ends (a restart), Running once its turn is admitted and for as long as the runtime keeps it (its
 * restarts and back-off included), and Down once the runtime settled it with no stop asked. A program the engine holds no live task of
 * and that names a key with no value is said Waiting by the caller, which reads the Secrets, over what is answered here. As a Pod's phase
 * is Pending with its PodScheduled condition saying Unschedulable and why, never Running, until the scheduler places it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Program } from 'objects';

/**
 * A program's task, as far as its status reads it: when it was filed (absent where the engine holds none), whether the runtime settled
 * it, whether a stop was asked of it, its attempts, and, off its view, where it stands with admission (`queued` while it waits,
 * `admitted` until its turn starts, absent once started or never queued) and, in words, why the last pass left it waiting
 * (`words`, as `admissionWords` says it: the caller words it, so the status leans on no arithmetic of a byte count).
 */
export type ProgramHeld = {
  readonly filedAt?: string | undefined;
  readonly settled: string | null;
  readonly stopRequested?: boolean | undefined;
  readonly attempts: readonly { readonly startedAt: string; readonly endedAt: string | null }[];
  readonly admission?: 'queued' | 'admitted' | undefined;
  readonly words?: string | undefined;
};

/** The status of a factory's program, as its object carries it. */
export type ProgramStatus = NonNullable<Program['status']>;

/** Whether the engine holds the program's task filed. */
const filed = (held: ProgramHeld | undefined) => held !== undefined && held.filedAt !== undefined;

/** Whether the runtime settled the program's task. */
const settled = (held: ProgramHeld | undefined) => held !== undefined && held.settled !== null;

/** Whether a stop was asked of the program's task, which the controller answers by filing it again once it ended. */
const startsAgain = (held: ProgramHeld | undefined) => held !== undefined && held.stopRequested === true;

/** Whether the runtime has not yet started the program's turn it holds queued: waiting for its word, or given it and not started. */
const notAdmitted = (held: ProgramHeld | undefined) => held !== undefined && held.admission !== undefined;

const programStatusSpec = spec<(held: ProgramHeld | undefined, id: string) => ProgramStatus>({
  open: ['output.since'],
  ensures: {
    pendingExactlyWhereNotFiled: {
      description: 'A program is Pending exactly where the engine holds no task of it filed, with no restarts, no since and no message',
      condition: ({ input: [held], output }) =>
        (output.phase === 'Pending') === !filed(held) &&
        (output.phase !== 'Pending' || (output.restarts === 0 && output.since === undefined && output.message === undefined)),
    },
    downExactlyWhereSettled: {
      description: 'A filed program is Down exactly where the runtime settled its task with no stop asked, and says how it runs again',
      condition: ({ input: [held], output }) =>
        (output.phase === 'Down') === (filed(held) && settled(held) && !startsAgain(held)) &&
        (output.phase !== 'Down' || output.message !== undefined),
    },
    waitingExactlyWhereItIsToStart: {
      description:
        'A filed program is Waiting exactly where a stop was asked of it, so it starts again, or where its turn is not admitted and started yet, and says why',
      condition: ({ input: [held], output }) =>
        (output.phase === 'Waiting') === (filed(held) && (startsAgain(held) || (!settled(held) && notAdmitted(held)))) &&
        (output.phase !== 'Waiting' || output.message !== undefined),
    },
    waitingSinceItWasFiled: {
      description: 'One that waits to be admitted waits since it was filed; one that starts again says no time, since nothing kept it',
      condition: ({ input: [held], output }) =>
        output.phase !== 'Waiting' || output.since === (startsAgain(held) ? undefined : held?.filedAt),
    },
    runningNeverWhileNotAdmitted: {
      description:
        'A program is never Running while its task waits to be admitted or was asked to stop, and a Running one says nothing to do',
      condition: ({ input: [held], output }) =>
        output.phase !== 'Running' ||
        (!notAdmitted(held) && !startsAgain(held) && filed(held) && !settled(held) && output.message === undefined),
    },
    restartsAreTheAttemptsAfterTheFirst: {
      description: "A filed program's restarts are its task's attempts after the first",
      condition: ({ input: [held], output }) =>
        !filed(held) || output.restarts === (held === undefined || held.attempts.length === 0 ? 0 : held.attempts.length - 1),
    },
  },
});

/** `programStatus`'s type, which `src/program/program.ts` takes. */
export type ProgramStatusOf = Implementation<typeof programStatusSpec>;
