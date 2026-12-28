/**
 * What a step under its checks is on now (`checkingOn`, src/check/checking-on.ts), the word a run's status serves as `checking` beside the
 * reason `Checking`: whether a check's command runs on this machine, whether one of its commands has yet to start, or whether all that is
 * left to it is a condition somebody else writes. A step's checks may stand side by side, a command and a condition at once, so the word
 * is of them all: a command that runs is said first, since it holds memory and processor here; then one that has yet to start, since the
 * step still owes work of its own; and a condition only where no work of the step's own is left before it.
 *
 * It reads where each check stands and which of the two kinds it is, never its name, nor a condition's or its writer's words.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * Where a check of the step's current try stands: its turn has not come, an earlier check it runs after not having passed (`later`); its
 * turn has come and nothing is filed for it (`due`); its task is filed and has not begun (`queued`); its task has begun and not ended
 * (`running`); or it has its verdict (`settled`).
 */
export type CheckStands = 'later' | 'due' | 'queued' | 'running' | 'settled';

/** A check of the step as this choice reads it: whether it runs a command or waits on a condition, and where it stands. */
export type CheckingCheck = { readonly on: 'command' | 'condition'; readonly stands: CheckStands };

/**
 * What the step's checking is on: a command that runs here (`command`), a command that has yet to start (`start`), or a condition another
 * writes (`condition`). The closed words `objects` serves (`CHECKING_ON`), which the orchestrator's return is held to.
 */
export type CheckingOn = 'command' | 'start' | 'condition';

/** A check's command runs on this machine now. */
const runs = (c: CheckingCheck) => c.on === 'command' && c.stands === 'running';

/** A check's command whose turn has come has yet to start: filed and waiting for room, or not filed yet. */
const yetToStart = (c: CheckingCheck) => c.on === 'command' && (c.stands === 'due' || c.stands === 'queued');

/** A condition whose turn has come has no verdict yet; the task that only prints a decided one is part of that wait. */
const awaited = (c: CheckingCheck) => c.on === 'condition' && c.stands !== 'later' && c.stands !== 'settled';

const checkingOnSpec = spec<(checks: readonly CheckingCheck[]) => CheckingOn>({
  ensures: {
    aCommandExactlyWhileOneRuns: {
      description: 'The step is on a command exactly while a command of one of its checks runs, whatever else its checks wait on',
      condition: ({ input: [checks], output }) => (output === 'command') === checks.some(runs),
    },
    aConditionExactlyWhenNoWorkOfItsOwnIsLeft: {
      description: 'The step is on a condition exactly when one is awaited and no command runs or has yet to start',
      condition: ({ input: [checks], output }) =>
        (output === 'condition') === (checks.some(awaited) && !checks.some(runs) && !checks.some(yetToStart)),
    },
  },
});

/** `checkingOn`'s type, which src/check/checking-on.ts takes. */
export type CheckingOnOf = Implementation<typeof checkingOnSpec>;
