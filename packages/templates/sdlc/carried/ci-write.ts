/**
 * What `ci-watch.ts` writes for one condition of one step's try, decided from what it read: whether the step has reached the condition
 * (`conditionDue`), what is done for the condition `pushed`, the run's branch on the remote and its pull request (`pushedWrite`), for
 * `ci`, CI at the head of that pull request (`headWrite`), and for `base-ci`, CI at the merge commit on the base branch (`mergeWrite`);
 * and whether what a program says of a condition is written at all, over what the api serves of it (`writeDue`, for `condition.ts`).
 * Pure, reading no process and calling nothing; the laws are proved by `contracts/ci-write.contract.ts`, beside the template. It imports
 * only that contract's types, by a whole `import type`, which the run's type stripping erases, so the frozen copy, where no
 * `contracts/` sits, loads nothing of it.
 */
import type {
  Act,
  Asked,
  Ci,
  CiWait,
  ConditionDue,
  HeadRead,
  HeadWrite,
  MergeRead,
  MergeWrite,
  Opened,
  Pull,
  Push,
  PushedAct,
  PushedRead,
  PushedWrite,
  Red,
  RejudgeAct,
  RejudgeRead,
  RejudgeWrite,
  Said,
  WaitState,
  WriteDue,
} from '../../contracts/ci-write.contract.ts';

export type { Act, Asked, Ci, CiWait, HeadRead, MergeRead, Opened, Pull, Push, PushedAct, PushedRead, Red, RejudgeAct, RejudgeRead, Said };

/**
 * Whether the step has reached a condition: it is checking its try, a check of it waits on the condition, and every check listed before
 * the first such check passed on this try.
 * @param checking Whether the step's status is `checking`.
 * @param waits Whether a check of the step waits on the condition.
 * @param ahead Whether each check listed before the first that waits on the condition passed, in order.
 */
export const conditionDue: ConditionDue = (checking, waits, ahead) => checking && waits && ahead.every((passed) => passed);

/**
 * What is done for the condition `pushed` of a step's try, asked again after each push, opening and update of the same pass.
 * @param r What was read of the machine, the closeout, the push and the open pull requests.
 */
export const pushedWrite: PushedWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (!r.reachable || !r.labelled || (r.opened !== 'none' && r.opened !== 'open')) return 'person';
  if (!r.own || !r.told || r.push === 'rejected' || r.asked === 'refused') return 'retry';
  if (r.push === 'due') return 'push';
  if (r.push === 'failed' || r.asked === 'failed') return 'wait';
  if (r.opened === 'none') return 'open';
  if (!r.matches) return 'update';
  return r.shown ? 'pass' : 'wait';
};

/**
 * What is done for the condition `ci` of a step's try: a pull request that conflicts with its base is refreshed where the factory names a
 * refresh and the step has a workspace, and refused otherwise.
 * @param r What was read of the pull request and its context.
 */
export const headWrite: HeadWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (r.pull === 'merged') return 'pass';
  if (r.pull === 'none') return 'wait';
  if (!r.ours) return 'nothing';
  if (r.pull === 'conflicting') return r.refreshes ? 'refresh' : 'refuse';
  if (r.ci === 'passed' || r.ci === 'undeclared') return 'pass';
  if (r.ci === 'failed') return r.red === 'rerun' ? 'rerun' : 'refuse';
  if (r.ci === 'absent' && r.stuck) return 'dispatch';
  return 'wait';
};

/**
 * What is done for the condition `base-ci` of a step's try.
 * @param r What was read of the merge and its context.
 */
export const mergeWrite: MergeWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (!r.waits) return 'pass';
  if (!r.merged) return 'wait';
  if (r.sameTree || r.ci === 'undeclared' || r.ci === 'passed') return 'pass';
  if ((r.ci === 'failed' || r.ci === 'superseded') && r.tip === 'passed') return 'pass';
  if (r.ci === 'failed') return r.red === 'rerun' ? 'rerun' : 'refuse';
  if (r.ci === 'superseded' && r.tip === 'failed') return 'refuse';
  return 'wait';
};

/**
 * What is done with a `ci` already written on a land step: a red that names a head the run's branch moved past is judged again once the
 * pull request shows the tip, which is pushed first where it was not; a pass is judged again where the landing then found the head red.
 * @param r What was read of the condition, the pull request and the tip of the run's result branch.
 */
export const rejudgeWrite: RejudgeWrite = (r) => {
  const open = r.pull === 'open' || r.pull === 'conflicting';
  if (!r.stands) return 'nothing';
  if (r.status === 'True') return r.redAtLanding && open && r.tip === 'head' ? 'rejudge' : 'nothing';
  if (r.status !== 'False' || r.judged !== 'other') return 'nothing';
  if (r.pull === 'merged') return 'rejudge';
  if (!open || r.tip === 'apart') return 'nothing';
  return r.tip === 'ahead' ? 'push' : 'rejudge';
};

/**
 * Where a CI context with no verdict stands, as the word `ci` and `base-ci` are written Unknown with.
 * @param ci How the context reads.
 * @param started For each run that reported it, whether it has started.
 */
export const waitState: WaitState = (ci, started) => {
  if (ci === 'superseded') return 'Cancelled';
  if (ci !== 'pending') return 'Expected';
  return started.some((one) => one) ? 'Running' : 'Queued';
};

/**
 * Whether a condition is written: nothing is served of it, or what is served says another thing or offers other fixes.
 * @param was What the api serves of the condition for the try; undefined where it serves none.
 * @param said What the program is about to write.
 * @param sameRemedies Whether the fixes served are the ones about to be written, none on either side being the same.
 */
export const writeDue: WriteDue = (was, said, sameRemedies) =>
  was === undefined ||
  !sameRemedies ||
  was.status !== said.status ||
  (was.reason ?? '') !== (said.reason ?? '') ||
  (was.message ?? '') !== (said.message ?? '') ||
  (was.subject ?? '') !== (said.subject ?? '') ||
  (was.link ?? '') !== (said.link ?? '');
