/**
 * The ways out of a run that waits on one which never succeeds without a person (`waitedWays`, proved by
 * contracts/waited-ways.contract.ts), and the blocker they are served on (`waitedBlocker`). Pure.
 */
import { ACT_WORDS, type Act, type Blocker, remediesServed, type Remedy, type WaitBlock } from 'objects';
import type { Wait } from '../../contracts/hold.contract.ts';
import type { DeadWait, WaitedWay, WaitedWaysOf } from '../../contracts/waited-ways.contract.ts';
import { runNamespace } from '../run-list/index.ts';

/** `way` alone where it is offered, else nothing. */
const where = (offered: boolean, way: WaitedWay) => (offered ? [way] : []) satisfies readonly WaitedWay[];

/**
 * The ways out offered of a wait on a run that never succeeds, the one that keeps the most work first.
 * @param wait Why the run waited on never succeeds, whether a step of it takes another try, and whether what waits is held.
 */
export const waitedWays: WaitedWaysOf = (wait) => [
  ...where(wait.why === 'failed' && wait.tried, 'retry'),
  ...where(wait.why !== 'missing', 'release'),
  ...where(wait.held, 'lift'),
  'cancel',
  ...where(wait.why === 'missing' && !wait.held, 'restart'),
];

/** A run waited on, with the part of a split it was started for where a join waits on it (`part`). */
type Waited = Wait & { readonly part?: string };

/** Why a run waited on never succeeds, null where it still may. */
const whyOf = (w: Wait) => {
  if (w.missing) return 'missing';
  if (w.cancelledAt) return 'cancelled';
  return w.failed ? 'failed' : null;
};

const REASONS = { missing: 'RunMissing', cancelled: 'RunCancelled', failed: 'RunFailed' } as const satisfies Record<
  DeadWait['why'],
  WaitBlock
>;

/** Why it never succeeds, in words. */
const messageOf = (w: Waited, why: DeadWait['why']) => {
  const started = w.part === undefined ? '' : `, started for part ${w.part}`;
  if (why === 'missing') return w.card === undefined ? `The store has no run ${w.run}${started}.` : `The store has no card ${w.card}.`;
  const at = w.card === undefined ? started && `${started},` : `, where card ${w.card} stands,`;
  return why === 'cancelled'
    ? `${w.run}${at} was cancelled at ${w.cancelledAt}, and a cancelled run never succeeds.`
    : `${w.run}${at} failed, and a failed run does not succeed on its own.`;
};

/** The run a command is of. */
const ofRun = (id: string) => ({ runId: { value: id } }) satisfies Act['args'];

/** What starting the work again is, in words: with every part of its split started afresh, or with no wait on the run that is not there. */
const restartOf = (w: Waited) =>
  w.part === undefined
    ? { name: 'Start the work again without it', hint: `Start the work again without --after ${w.run}.` }
    : { name: 'Start the work again', hint: 'Start a new run of the work, which starts a run for each part again.' };

/**
 * A way as a remedy: of the run waited on, in its namespace, or of the run that waits, in its own. Calling off a run that joins parts
 * says that the others go on, since it stops that run alone.
 */
function remedyOf(way: WaitedWay, w: Waited, waiter: Waiter) {
  if (way === 'restart') return restartOf(w);
  const acts: Readonly<Record<typeof way, { name: string; act: Act }>> = {
    retry: { name: 'Try the failed run again', act: { command: 'retry', args: { ...ofRun(w.run), step: { value: w.tried ?? '' } } } },
    release: { name: 'Go on without it', act: { command: 'release', args: ofRun(w.run) } },
    lift: { name: 'Lift the hold', act: { command: 'hold', args: { ...ofRun(waiter.id), off: { value: true } } } },
    cancel: {
      name: w.part === undefined ? 'Cancel this run' : 'Cancel this run; its other parts keep running',
       act: { command: 'cancel', args: ofRun(waiter.id) },
    },
  };
  const { name, act } = acts[way];
  return { name, acts: [act] } satisfies Remedy;
}

/** The run that waits: its id, its factory, and whether what waits is a hold a person put. */
type Waiter = { readonly id: string; readonly factory?: string | undefined; readonly held: boolean };

/**
 * The first way out of a wait on a run, as its command: what a wait asked at a gate offers.
 * @param w The run waited on.
 * @param waiter The run that waits.
 */
export function waitedAct(w: Wait, waiter: Waiter) {
  const remedy = remediesOf(w, waiter)[0];
  return remedy !== undefined && 'acts' in remedy ? (remedy.acts[0] ?? null) : null;
}

/** The ways out of a dead wait, served, none where the run waited on may still succeed. */
function remediesOf(w: Waited, waiter: Waiter) {
  const why = whyOf(w);
  if (why === null) return [];
  return waitedWays({ why, tried: w.tried !== undefined, held: waiter.held }).flatMap((way) =>
    remediesServed(ACT_WORDS, [remedyOf(way, w, waiter)], runNamespace(way === 'retry' || way === 'release' ? w.factory : waiter.factory)),
  );
}

/**
 * What a run waited on that never succeeds without a person answers as a blocker, none where it still may.
 * @param w The run waited on, and the part it was started for where a join waits on it.
 * @param waiter The run that waits.
 */
export function waitedBlocker(w: Waited, waiter: Waiter) {
  const why = whyOf(w);
  if (why === null) return [];
  const blocker: Blocker = { reason: REASONS[why], message: messageOf(w, why), remedies: remediesOf(w, waiter), pressable: true };
  return [blocker];
}
