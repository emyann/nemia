/**
 * Who unblocks a step's check that did not pass (`checkUnblock`, proved by contracts/check-unblock.contract.ts): the one judgement the
 * served `StepCheck.unblock` (src/resource/checks.verb.ts) and `retries:` (`ownRetry`, src/retry/retry.ts) both read.
 */
import type { CheckUnblockOf } from '../../contracts/check-unblock.contract.ts';

/**
 * What unblocks a check, from how it went: nothing for one that passed, is running, was not filed or is unknown; a recheck for a machine's
 * memory kill and for a check that did not finish; else the word its condition's writer gave, else a person for a refusal the step's
 * `checkFailurePolicy:` hands a person (`FailStep`), else a retry. Pure.
 * @param check How the check went, whose memory the OOM killer took, the policy's action on its exit and the writer's word.
 */
export const checkUnblock: CheckUnblockOf = (check) => {
  if (check.result !== 'failed' && check.result !== 'unfinished') return null;
  if (check.killedBy === 'machine' || check.result === 'unfinished') return 'recheck';
  if (check.written !== null) return check.written;
  return check.action === 'FailStep' ? 'person' : 'retry';
};
