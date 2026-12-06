/**
 * Where a wait point stands (agent-orchestrator, src/wait-point/wait-point.ts, `waitState`): the one question a run's reconcile, and
 * every other reader, asks of a gate, a hold or a release — done, or still waiting — answered off the run's own records as the Run door
 * composed them, and carried nowhere. Shaped as Effect's `DurableDeferred` (`effect/workflow`): a named wait (`WaitPointName`), a token
 * that names one wait of one run (`WaitToken`), and a result that code outside the run completes — `nemia approve` a gate, a person or
 * the pass lifting a hold, `nemia release` a run's waiters (the `WaitPoint` service, src/wait-point/wait-point.store.ts).
 *
 * A gate waits for a person's approval of the try its step is on: an approval of an earlier try was spent by the try after it, and opens
 * no later gate. A hold waits while it stands on the run, and is done once lifted. A run's release is done once a person released its
 * waiters by hand; a release by success is `waitStanding`'s (contracts/waited-run.contract.ts), not this.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The waits a run's reconcile asks after: a step's gate, a person's hold on the run, and a person's release of the run's waiters. */
export type WaitPointName = 'gate' | 'hold' | 'release';

/** The wait at a step's gate on one try: done once a person approves that try (`nemia approve <run> <step>`). */
export type GateWait = { readonly point: 'gate'; readonly run: string; readonly step: string; readonly try: number };

/** A person's hold on a run (`nemia hold`): waiting while it stands, done once lifted by hand or by the pass. */
export type HoldWait = { readonly point: 'hold'; readonly run: string };

/** A person's release of every run that waits on this one (`nemia release <run>`): done once given. */
export type ReleaseWait = { readonly point: 'release'; readonly run: string };

/** One wait of one run, as a reader names it: which wait point, the run, and for a gate its step and try. */
export type WaitToken = GateWait | HoldWait | ReleaseWait;

/** An approval as the decision reads it: the step it approves and the try it names. */
export type GateMark = { readonly step: string; readonly try: number };

/**
 * What of a run's records a wait reads: the run (`run`), the approvals standing at its gates (`approvals`, each by step and try),
 * whether a hold stands on it (`held`), and whether a person released its waiters (`released`).
 */
export type WaitFacts = {
  readonly run: string;
  readonly approvals: readonly GateMark[];
  readonly held: boolean;
  readonly released: boolean;
};

/** Where a wait stands: its result is there (`done`), or not yet (`waiting`). */
export type WaitState = 'done' | 'waiting';

/** Whether an approval among `facts` names exactly the step and the try the gate waits on. */
const approvedTry = (token: GateWait, facts: WaitFacts) => facts.approvals.some((a) => a.step === token.step && a.try === token.try);

const waitStateSpec = spec<(token: WaitToken, facts: WaitFacts) => WaitState>({
  requires: ({ input: [token, facts] }) => token.run === facts.run,
  ensures: {
    aGateIsDoneExactlyByAnApprovalOfItsTry: {
      description:
        "A gate is done exactly when a person's approval names its step and the try it waits on: an approval of another try, or of another step, opens it not",
      condition: ({ input: [token, facts], output }) => token.point !== 'gate' || (output === 'done') === approvedTry(token, facts),
    },
    aHoldWaitsExactlyWhileItStands: {
      description: 'A hold waits exactly while it stands on the run, and is done once lifted, whatever the gates and the release say',
      condition: ({ input: [token, facts], output }) => token.point !== 'hold' || (output === 'waiting') === facts.held,
    },
    aReleaseIsDoneExactlyOnceGiven: {
      description: "A run's release is done exactly when a person released its waiters, whatever its gates and its hold say",
      condition: ({ input: [token, facts], output }) => token.point !== 'release' || (output === 'done') === facts.released,
    },
  },
});

/** `waitState`'s type, which src/wait-point/wait-point.ts takes: where one wait of a run stands, off that run's records. */
export type WaitStateOf = Implementation<typeof waitStateSpec>;
