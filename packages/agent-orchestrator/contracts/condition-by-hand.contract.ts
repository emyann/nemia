/**
 * Whether a person is offered the command that writes a condition by hand, and why (agent-orchestrator, src/condition/condition.ts,
 * `conditionByHand`): only where nothing else will write it. A wait whose writer runs is that program's to end, and says no more than
 * where it stands; one whose writer is down, not started or absent, or that has stood Unknown past its patience (`conditionOverdue`), is
 * served with the command and the reason (`StepCondition.byHand`), which every client draws or prints as it is.
 *
 * The reason is one word of a closed set, `objects`' `BY_HAND_REASONS`, which the code holds equal to `ByHandReason`. Why the writer does
 * not run comes before how long the wait has stood: it is what a person mends first.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Why the command is offered: no program writes the condition, its writer is down, or not started yet, or the wait is past its hour. */
export type ByHandReason = 'Absent' | 'Down' | 'Pending' | 'Overdue';

/**
 * Who writes the condition, as the factory's programs stand: the phase of the program that does, `Absent` where none does, and `Unread`
 * where the programs were not read, so nothing is said of them.
 */
export type WriterStands = 'Pending' | 'Waiting' | 'Running' | 'Down' | 'Absent' | 'Unread';

/** A condition a step's check waits on: whether it is decided for the try the step is on, who writes it, and whether it is overdue. */
export type ConditionWaited = { readonly decided: boolean; readonly writer: WriterStands; readonly overdue: boolean };

/** Whether the writer's task has not started its process: not filed yet, or filed and not admitted. */
const notStarted = (writer: WriterStands) => writer === 'Pending' || writer === 'Waiting';

/** Whether the writer is known not to be running. */
const stopped = (writer: WriterStands) => writer === 'Absent' || writer === 'Down' || notStarted(writer);

const conditionByHandSpec = spec<(waited: ConditionWaited) => ByHandReason | null>({
  ensures: {
    neverOnceDecided: {
      description: 'A condition written True or False for the try is offered to nobody',
      condition: ({ input: [w], output }) => !w.decided || output === null,
    },
    neverWhileItsWriterRunsInTime: {
      description: 'A wait within its hour is not offered while its writer runs, nor where nobody read whether it does',
      condition: ({ input: [w], output }) => w.overdue || stopped(w.writer) || output === null,
    },
    absentWhereNoProgramWritesIt: {
      description: 'A wait no program of the factory writes is offered as Absent',
      condition: ({ input: [w], output }) => w.decided || w.writer !== 'Absent' || output === 'Absent',
    },
    downWhereItsWriterIsDown: {
      description: 'A wait whose writer the runtime will not start again is offered as Down',
      condition: ({ input: [w], output }) => w.decided || w.writer !== 'Down' || output === 'Down',
    },
    pendingWhereItsWriterHasNotStarted: {
      description: 'A wait whose writer is not filed or not admitted yet is offered as Pending',
      condition: ({ input: [w], output }) => w.decided || !notStarted(w.writer) || output === 'Pending',
    },
    overduePastItsHour: {
      description: 'A wait past its hour whose writer runs, or was not read, is offered as Overdue',
      condition: ({ input: [w], output }) => w.decided || !w.overdue || stopped(w.writer) || output === 'Overdue',
    },
  },
});

/** `conditionByHand`'s type, which `src/condition/condition.ts` takes. */
export type ConditionByHand = Implementation<typeof conditionByHandSpec>;
