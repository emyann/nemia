import type { WaitActionOf } from '../../contracts/wait-action.contract.ts';

/**
 * The button a waiting card holds: Approve for a run that waits at an approval's gate, Answer for one whose step waits on a person's
 * answer, and for one whose step's check failed or did not finish, the move the store says unblocks it (Recheck, Try again or Fix it),
 * each with the step it names; none for any other wait, a check nothing unblocks, a wait of no step, and a run that waits on nobody.
 * @param wait What the run waits on a person for (`waitOf`), null where it waits on nobody.
 */
export const waitActionOf: WaitActionOf = (wait) => {
  if (wait === null || wait.step === null) return null;
  if (wait.kind === 'approve' || wait.kind === 'answer') return { verb: wait.kind, step: wait.step };
  if ((wait.kind === 'check' || wait.kind === 'unfinished') && wait.unblock !== null)
    return { verb: wait.unblock === 'recheck' ? 'recheck' : wait.unblock === 'retry' ? 'retry' : 'fix', step: wait.step };
  return null;
};
