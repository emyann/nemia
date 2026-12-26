/**
 * What a check that did not pass answers as a blocker (`Blocker`, objects): why, what went wrong, and the ways out of it, each a remedy:
 * its condition's writer's where it gave some, else Nemia's own (`checkRemedies`). Pure.
 */
import { ACT_WORDS, type Act, type Blocker, type CheckBlock, type ConditionReason, remediesServed, type Remedy } from 'objects';
import type { CheckWayOut } from '../../contracts/check-remedies.contract.ts';
import type { CheckFailure } from '../../contracts/check-unblock.contract.ts';
import { checkRemedies, remedyPressable } from '../check/index.ts';
import { sendBackRemedy } from '../step-ways/step-ways.ts';

/**
 * What a try's blockers are offered for: the run and its namespace, whether the try is the one its step is on, whether the step waits on a
 * person now, whether another try of it must raise its cap, and the loop its work can be sent back to, null where there is none.
 */
export type Offered = {
  readonly runId: string;
  readonly namespace: string;
  readonly current: boolean;
  readonly waitsOnPerson: boolean;
  readonly pastCap: boolean;
  readonly loop: string | null;
};

/** The check a blocker is of: its name, whether its step has others, and its step with whether that has a session to try again. */
export type BlockedCheck = { readonly name: string; readonly several: boolean; readonly step: string; readonly session: boolean };

/** What a check's condition's writer said with its False, each absent where it gave none. */
export type WriterSaid = { readonly reason?: ConditionReason; readonly message?: string; readonly remedies?: readonly Remedy[] };

/** The name each way out is read by. */
const NAMES: Readonly<Record<CheckWayOut, string>> = {
  recheck: 'Check again',
  'recheck-mended': 'Check again once it is mended',
  retry: 'Try the step again',
};

/** The command each way out is: a recheck names its check where the step has several, and a try past the cap asks the new one. */
function actOf(way: CheckWayOut, { name, several, step }: BlockedCheck, { runId, pastCap }: Offered) {
  const cap: Act['args'] = pastCap ? { budget: { open: 'amount' } } : {};
  const named: Act['args'] = several ? { check: { value: name } } : {};
  const own: Act['args'] = way === 'retry' ? cap : { mode: { value: 'recheck' }, ...named };
  return { command: 'retry', args: { runId: { value: runId }, step: { value: step }, ...own } } satisfies Act as Act;
}

/** Why the check blocks, in Nemia's own words. */
const blockOf = ({ result, killedBy }: CheckFailure) =>
  (killedBy === 'machine'
    ? 'MachineOutOfMemory'
    : killedBy === 'limit'
      ? 'CheckOutOfMemory'
      : result === 'unfinished'
        ? 'CheckUnfinished'
        : 'CheckFailed') satisfies CheckBlock;

/** A check as a sentence calls it: one written `check: <line>` has no name of its own. */
const calledOf = (name: string) => (name === 'check' ? 'check' : `check ${name}`);

/** What went wrong with the check `name` calls, which ended `exit`, null where its condition's writer failed it, by why it blocks. */
const WRONG: Readonly<Record<CheckBlock, (name: string, exit: string | null) => string>> = {
  CheckFailed: (name, exit) =>
    exit === null ? `The ${name} failed: its condition was written False, with no message.` : `The ${name} failed (${exit}).`,
  CheckUnfinished: (name) => `The ${name} did not finish, so it judged nothing.`,
  MachineOutOfMemory: (name) => `The machine ran out of memory while the ${name} ran, so it judged nothing.`,
  CheckOutOfMemory: (name) => `The ${name} ran out of the memory it is allowed.`,
};

/**
 * What a check answers as a blocker, or undefined where nothing blocks: its writer's reason, message and remedies where it gave them,
 * each else Nemia's own. A remedy whose command is no more is left out, and Nemia's take over where none is left. The work of the loop
 * before the
 * step sent back comes after them, where the run takes it.
 * @param failure How the check went, as `checkUnblock` reads it.
 * @param check The check, and its step.
 * @param offered What its remedies are offered for.
 * @param exit How it ended, in words, said where it failed and no writer spoke; null for a check that waits on a condition.
 * @param said What its condition's writer said with its False; nothing for a check that runs a command.
 */
export function checkBlocker(failure: CheckFailure, check: BlockedCheck, offered: Offered, exit: string | null, said: WriterSaid = {}) {
  const ways = checkRemedies(failure, check.session);
  if (ways.length === 0) return undefined;
  const own = ways.map((way) => ({ name: NAMES[way], acts: [actOf(way, check, offered)] }));
  const served = (remedies: readonly Remedy[]) => remediesServed(ACT_WORDS, remedies, offered.namespace);
  const given = served(said.remedies ?? []);
  const block = blockOf(failure);
  return {
    reason: said.reason ?? block,
    message: said.message?.trim() ? said.message : WRONG[block](calledOf(check.name), exit),
    remedies: [
      ...(given.length > 0 ? given : served(own)),
      ...(offered.loop === null ? [] : served([sendBackRemedy(offered.runId, offered.loop)])),
    ],
    pressable: remedyPressable(offered),
  } satisfies Blocker as Blocker;
}
