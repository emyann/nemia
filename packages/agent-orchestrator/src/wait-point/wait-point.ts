/**
 * The wait point's pure half: where a gate, a hold and a release stand (`waitState`, proved by `contracts/wait-point.contract.ts`), and the
 * readers every other file of the orchestrator reads them by, in place of the run's own `approvals`, `hold` and `released` (which
 * `test/wait-point.test.ts` refuses outside the record and this folder). Shaped as Effect's DurableDeferred: a named wait,
 * a token that names one wait of one run, and a result that code outside the run completes (`WaitPoint`, `wait-point.store.ts`). Pure.
 */
import type { GateWait, HoldWait, ReleaseWait, WaitFacts, WaitState, WaitStateOf, WaitToken } from '../../contracts/wait-point.contract.ts';
import { liftedWith, tryOf, type Approval, type Hold, type Released, type Run } from '../record/record.ts';
import { approvalOutrun } from '../gate-files/gate-files.ts';

/** The names of the waits a run's reconcile asks after; a glossary row's type. @public */
export type { WaitPointName } from '../../contracts/wait-point.contract.ts';

/** The parts of a run a wait reads: its id where it has one, and the records a person's files put on it. */
export type Waited = Partial<Pick<Run, 'id' | 'approvals' | 'hold' | 'released'>>;

/**
 * Where one wait of a run stands, off that run's records: done, or waiting. Pure. Proved by tsverify, which knip cannot see. @public
 * @param token The wait: which point, the run, and for a gate its step and try.
 * @param facts What of the run's records a wait reads (`waitFactsOf`).
 */
export const waitState: WaitStateOf = (token, facts) => {
  if (token.point === 'gate') return facts.approvals.some((a) => a.step === token.step && a.try === token.try) ? 'done' : 'waiting';
  if (token.point === 'hold') return facts.held ? 'waiting' : 'done';
  return facts.released ? 'done' : 'waiting';
};

/**
 * What of a run's records a wait reads. Pure.
 * @param run The run, as the Run door composed it.
 */
const waitFactsOf = (run: Waited) =>
  ({
    run: run.id ?? '',
    approvals: (run.approvals ?? []).map((a) => ({ step: a.step, try: a.try })),
    held: run.hold !== undefined,
    released: run.released !== undefined,
  }) satisfies WaitFacts;

/**
 * The wait at a step's gate on one try. Pure.
 * @param run The run.
 * @param step The step's name.
 * @param n The try the gate waits on.
 */
export const gateWait = (run: Waited, step: string, n: number) => ({ point: 'gate', run: run.id ?? '', step, try: n }) satisfies GateWait;

/**
 * The wait of a person's hold on a run. Pure.
 * @param run The run's record, or what of it a wait reads: its id is the token's run.
 */
export const holdWait = (run: Waited) => ({ point: 'hold', run: run.id ?? '' }) satisfies HoldWait;

/**
 * The wait of a person's release of a run's waiters. Pure.
 * @param run The run's record, or what of it a wait reads: its id is the token's run.
 */
export const releaseWait = (run: Waited) => ({ point: 'release', run: run.id ?? '' }) satisfies ReleaseWait;

/**
 * Where a wait of a run stands. Pure.
 * @param token The wait.
 * @param run The run.
 */
const stateOf = (token: WaitToken, run: Waited) => waitState(token, waitFactsOf(run)) satisfies WaitState;

/**
 * The approval of one try of a gate, if a person gave one. Pure.
 * @param run The run's record.
 * @param token The gate's wait.
 */
export const gateApproval = (run: Waited, token: GateWait) =>
  stateOf(token, run) === 'done' ? run.approvals?.find((a) => a.step === token.step && a.try === token.try) : undefined;

/**
 * The approval of the try a step is on, if a person gave one (`nemia approve`). One for an earlier try was spent by the try after it. Pure.
 * @param run The run's record.
 * @param step The step's name.
 */
export const approvalOf = (run: Run, step: string) => gateApproval(run, gateWait(run, step, tryOf(run, step)));

/**
 * The approvals that are over: each names a try its step is past, or no longer covers the files its gate lists, the branch having moved
 * since (`approvalOutrun`). The tick consumes these, as it does a spent ask. Pure.
 * @param run The run's record.
 */
export const spentApprovals = (run: Run) => (run.approvals ?? []).filter((a) => a.try < tryOf(run, a.step) || approvalOutrun(run, a));

/**
 * Every approval standing on a run, whatever its try. Pure.
 * @param run The run's record.
 */
export const approvalsOf = (run: Waited) => (run.approvals ?? []) satisfies readonly Approval[];

/**
 * Take approvals off the run a pass holds, as over or not to be read on it: their files are the store's to set aside. Changes `run`.
 * @param run The run's record, as the pass holds it.
 * @param over Whether an approval goes.
 */
export const dropApprovals = (run: Run, over: (approval: Approval) => boolean) => {
  run.approvals = (run.approvals ?? []).filter((approval) => !over(approval));
};

/**
 * The hold standing on a run, where the hold's wait waits; none once it is lifted. Pure.
 * @param run The run's record.
 */
export const holdOf = (run: Waited) => (stateOf(holdWait(run), run) === 'waiting' ? run.hold : undefined) satisfies Hold | undefined;

/**
 * The release a person gave a run's waiters, where that wait is done; none before. Pure.
 * @param run The run's record.
 */
export const releasedOf = (run: Waited) =>
  (stateOf(releaseWait(run), run) === 'done' ? run.released : undefined) satisfies Released | undefined;

/** A run with no hold on it, each shape of the run kept. */
type Unheld<R> = R extends unknown ? Omit<R, 'hold'> : never;

/**
 * A copy of a run without the hold on it, as the record read before a person held it. Pure.
 * @param run The run's record.
 */
export const unheldOf = <R extends Waited>(run: R) => {
  const { hold: _held, ...rest } = run;
  return rest as Unheld<R>;
};

/**
 * Take the lifted hold off the pass's own copy of a run, once the Run door has lifted it, and list it among the holds lifted as the door
 * did. The pass's value only; nothing is written.
 * @param run The run the pass is judging.
 * @param to The moment it lifted, as the Run door answered it.
 */
export const dropHold = (run: Run, to: string) => {
  if (run.hold) run.lifted = liftedWith(run.lifted ?? [], run.hold, to);
  delete run.hold;
};
