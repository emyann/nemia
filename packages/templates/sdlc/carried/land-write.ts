/**
 * What `land.ts` and `ci-watch.ts` do for one condition of one land step's try, decided from what it read: the condition `turn`, the
 * landing's one slot
 * (`turnWrite`; where the base has a merge queue only a run that changes a derived path takes it), and the condition `landed`: on GitHub
 * the run's pull request added to the base's merge queue where it has one, and merged by the program where it has none (`landWrite`),
 * and with no remote the run's result merged in the repository's own checkout (`localWrite`), each only once every file a gate of the run
 * asks about is accepted. Pure, reading no process and calling
 * nothing; the laws are proved by `contracts/land-write.contract.ts`, beside the template. It imports only that contract's types, by a
 * whole `import type`, which the run's type stripping erases, so the frozen copy, where no `contracts/` sits, loads nothing of it.
 */
import type { LandRead, LandWrite, LocalWrite, SendBackWrite, TurnWrite } from '../../contracts/land-write.contract.ts';

export type {
  Checkout,
  HeadCi,
  LandAct,
  LandRead,
  LocalAct,
  LocalRead,
  Mergeable,
  Pull,
  Queue,
  SendBackAct,
  SendBackRead,
  TurnAct,
  TurnRead,
} from '../../contracts/land-write.contract.ts';

/**
 * What is done for the condition `turn` of a land step's try.
 * @param r What was read of the factory's landing slot and the run's pull request.
 */
export const turnWrite: TurnWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (r.pull === 'merged') return 'pass';
  if (r.pull === 'other') return 'refuse';
  if (r.pull === 'none') return 'wait';
  if (r.ahead) return r.pushing ? 'wait' : 'push';
  if (r.queue && !r.derives) return r.ours ? 'parallel' : 'refuse';
  if (r.held) return 'wait';
  if (!r.ours) return 'refuse';
  return r.lacksBase ? 'refresh' : 'pass';
};

/**
 * The run's own whole open pull request on a base with no merge queue: brought up, waited on, judged again, refused or merged by the
 * program. Nothing moves its head, nor lands it, while a gate has yet to accept its files.
 */
const landDirect = (r: LandRead) => {
  if (!r.current) return r.accepted ? 'refresh' : 'wait';
  if (r.ci === 'red') return 'rejudge';
  if (r.ci === 'cancelled') return 'refuse';
  return r.ci === 'pending' || r.pull !== 'open' || r.mergeable !== 'yes' || !r.accepted ? 'wait' : 'merge';
};

/**
 * The run's own whole open pull request on a base with a merge queue: waited on in it or for the slot, brought up where the base changed
 * what it may not blend, judged again, refused, or added to it once.
 */
const landQueued = (r: LandRead) => {
  if (r.entry || (r.enqueued && !r.removed)) return 'wait';
  if (r.enqueued || r.queue === 'other') return 'refuse';
  if (r.behind) return 'wait';
  if (!r.current) return r.accepted ? 'refresh' : 'wait';
  if (r.pull === 'conflicting' || r.ci === 'cancelled') return 'refuse';
  if (r.ci === 'red') return 'rejudge';
  return r.ci === 'pending' || r.mergeable !== 'yes' || !r.accepted ? 'wait' : 'enqueue';
};

/**
 * What is done for the condition `landed` of a land step's try, on GitHub.
 * @param r What was read of the pull request and its context.
 */
export const landWrite: LandWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (r.pull === 'merged') return r.leftOut ? 'refuse' : 'pass';
  if (r.pull !== 'open' && r.pull !== 'conflicting') return 'refuse';
  if (!r.ours) return r.pushing ? 'wait' : 'refuse';
  if (r.leftOut) return 'refuse';
  return r.queue === 'none' ? landDirect(r) : landQueued(r);
};

/**
 * What is done for the condition `landed` of a land step's try, with no remote.
 * @param r What was read of the run's result branches and the repository's checkout.
 */
export const localWrite: LocalWrite = (r) => {
  if (!r.due || r.decided) return 'nothing';
  if (r.checkout === 'ours') return 'abort';
  if (r.onBase) return 'pass';
  if (r.checkout !== 'ready' || !r.accepted) return 'wait';
  return r.blended ? 'sendBack' : 'merge';
};

/** The most times the landing sends a run back to its implementer, conflicts and reds together: the next waits on a person. */
export const SEND_BACKS = 2;

/**
 * Whether a refusal of the landing goes back to the implementer or waits on a person.
 * @param r What the landing met, and how many times it sent the run back already.
 */
export const sendBackWrite: SendBackWrite = (r) => (r.cause !== 'other' && r.sent < SEND_BACKS ? 'send' : 'refuse');
