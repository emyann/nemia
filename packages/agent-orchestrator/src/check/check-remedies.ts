/**
 * What a check that did not pass answers as a blocker (`Blocker`, objects): why, what went wrong, and the ways out of it, each a remedy.
 * The ways out are its condition's writer's where it gave some, else Nemia's own (`checkRemedies`, proved by
 * contracts/check-remedies.contract.ts), worked out from the facts `checkUnblock` reads and never from its word. Whether they can be acted
 * on now, or are the record of what an earlier try offered, is `remedyPressable` (proved by contracts/remedy-pressable.contract.ts). Pure.
 */
import { ACT_WORDS, type Act, type Blocker, type CheckBlock, type ConditionReason, remediesServed, type Remedy } from 'objects';
import type { CheckRemediesOf, CheckWayOut } from '../../contracts/check-remedies.contract.ts';
import type { CheckFailure } from '../../contracts/check-unblock.contract.ts';
import type { RemedyPressableOf } from '../../contracts/remedy-pressable.contract.ts';

/**
 * The ways out Nemia gives a check that did not pass, the recommended one first: none for a check with nothing to get out of; its check run
 * again first where it judged nothing or its writer says so; run again once mended where a person mends it, or where the step has no
 * session to try again; else the step tried again.
 * @param check How the check went, as `checkUnblock` reads it.
 * @param session Whether the step has a session to try again: a wait node has none.
 */
export const checkRemedies: CheckRemediesOf = (check, session) => {
  if (check.result !== 'failed' && check.result !== 'unfinished') return [];
  if (check.result === 'unfinished' || check.killedBy === 'machine' || check.written === 'recheck')
    return session ? ['recheck', 'retry'] : ['recheck'];
  if (!session) return ['recheck-mended'];
  const persons = check.written === 'person' || (check.written === null && check.action === 'FailStep');
  return persons ? ['recheck-mended', 'retry'] : ['retry', 'recheck'];
};

/**
 * Whether a blocker's remedies can be acted on now: those of the try the step is on, while it waits on a person.
 * @param at Whether the try is the one the step is on, and whether the step waits on a person.
 */
export const remedyPressable: RemedyPressableOf = (at) => at.current && at.waitsOnPerson;

/**
 * What a try's blockers are offered for: the run and its namespace, whether the try is the one its step is on, whether the step waits on a
 * person now, and whether another try of it must raise its cap.
 */
export type Offered = {
  readonly runId: string;
  readonly namespace: string;
  readonly current: boolean;
  readonly waitsOnPerson: boolean;
  readonly pastCap: boolean;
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

/** What went wrong with the check `name`, which ended `exit`, by why it blocks. */
const WRONG: Readonly<Record<CheckBlock, (name: string, exit: string) => string>> = {
  CheckFailed: (name, exit) => `The check ${name} failed (${exit}).`,
  CheckUnfinished: (name) => `The check ${name} did not finish, so it judged nothing.`,
  MachineOutOfMemory: (name) => `The machine ran out of memory while the check ${name} ran, so it judged nothing.`,
  CheckOutOfMemory: (name) => `The check ${name} ran out of the memory it is allowed.`,
};

/**
 * What a check answers as a blocker, or undefined where nothing blocks: its writer's reason, message and remedies where it gave them, each
 * else Nemia's own. A remedy whose command is no more is left out, and Nemia's take over where none is left.
 * @param failure How the check went, as `checkUnblock` reads it.
 * @param check The check, and its step.
 * @param offered What its remedies are offered for.
 * @param exit How it ended, in words, said where it failed and no writer spoke.
 * @param said What its condition's writer said with its False; nothing for a check that runs a command.
 */
export function checkBlocker(failure: CheckFailure, check: BlockedCheck, offered: Offered, exit: string, said: WriterSaid = {}) {
  const ways = checkRemedies(failure, check.session);
  if (ways.length === 0) return undefined;
  const own = ways.map((way) => ({ name: NAMES[way], acts: [actOf(way, check, offered)] }));
  const given = remediesServed(ACT_WORDS, said.remedies ?? [], offered.namespace);
  const block = blockOf(failure);
  return {
    reason: said.reason ?? block,
    message: said.message?.trim() ? said.message : WRONG[block](check.name, exit),
    remedies: given.length > 0 ? given : remediesServed(ACT_WORDS, own, offered.namespace),
    pressable: remedyPressable(offered),
  } satisfies Blocker as Blocker;
}
