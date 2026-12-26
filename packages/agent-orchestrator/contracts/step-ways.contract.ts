/**
 * The ways out Nemia offers of a step that stops on a person for itself (agent-orchestrator, src/step-ways/step-ways.ts, `stepWays`), the
 * recommended one first: a call it was refused, its budget, its rounds, a missing closeout, or a session that failed, stopped or was lost.
 * A failed check says its own (`check-remedies.contract.ts`), and a gate and a question are answered, not mended.
 *
 * Whether the run takes a way is read off the refusals its command's handler asks, on the state as it stands (`retryRefusal`, `roundAsk`,
 * `acceptAsk`, `sendBackOf`), never off the step's word. This says which of those taken are offered, and in what order: by how much of the
 * work each keeps.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the run takes of a step now, each as its handler would answer the command. */
export type WaysTaken = {
  /** Its check run again, on the work as it stands. */
  readonly recheck: boolean;
  /** Another try that goes on from the last one. */
  readonly again: boolean;
  /** Another try from a new session. */
  readonly fresh: boolean;
  /** Another round of its loop. */
  readonly round: boolean;
  /** Its loop ended as it stands, on a person's reason. */
  readonly approve: boolean;
  /** The work of the loop before it sent back, with what to fix. */
  readonly sendBack: boolean;
  /** Whether a session does its work, which a person's words reach and a new one replaces: a command node and a remote agent have none. */
  readonly session: boolean;
  /** Whether a rule of its tools refused it a call, which only a new run can allow. */
  readonly ruled: boolean;
};

/**
 * One way out, which src/step-ways/step-ways.ts writes as a remedy: `tell` is `again` with a person's words, and `allow` is no command but
 * what to change for a new run, in words.
 */
export type StepWay = 'recheck' | 'again' | 'tell' | 'round' | 'approve' | 'send-back' | 'fresh' | 'allow';

/** How far down each way stands: the less of the work it keeps, the further. */
const PLACE: Readonly<Record<StepWay, number>> = {
  recheck: 0,
  again: 1,
  tell: 2,
  round: 3,
  approve: 4,
  'send-back': 5,
  fresh: 6,
  allow: 7,
};

const stepWaysSpec = spec<(taken: WaysTaken) => readonly StepWay[]>({
  ensures: {
    itsCheckAgainWhereTaken: {
      description: 'Its check is offered again exactly where the run takes a recheck',
      condition: ({ input: [t], output }) => output.includes('recheck') === t.recheck,
    },
    goingOnWhereTaken: {
      description: 'Another try is offered exactly where the run takes one',
      condition: ({ input: [t], output }) => output.includes('again') === t.again,
    },
    wordsOnlyToASession: {
      description: 'A try with a person’s words is offered exactly where one is taken and a session is there to read them',
      condition: ({ input: [t], output }) => output.includes('tell') === (t.again && t.session),
    },
    aNewSessionWhereItDiffers: {
      description:
        'A new session is offered exactly where the run takes one and it is not the same try over: a step with no session is only tried again',
      condition: ({ input: [t], output }) => output.includes('fresh') === (t.fresh && (t.session || !t.again)),
    },
    aRoundWhereTaken: {
      description: 'Another round is offered exactly where the run takes one',
      condition: ({ input: [t], output }) => output.includes('round') === t.round,
    },
    enoughWhereTaken: {
      description: 'Ending the loop as it stands is offered exactly where the run takes it',
      condition: ({ input: [t], output }) => output.includes('approve') === t.approve,
    },
    theLoopsWorkWhereTaken: {
      description: 'Sending back the work of the loop before it is offered exactly where the run takes it',
      condition: ({ input: [t], output }) => output.includes('send-back') === t.sendBack,
    },
    aRuleIsSaid: {
      description: 'What to allow in a new run is said exactly where a rule refused the call: a call nobody judged has no rule to change',
      condition: ({ input: [t], output }) => output.includes('allow') === t.ruled,
    },
    mostWorkKeptFirst: {
      description:
        'The ways stand by how much of the work they keep, the most first and so recommended, each once: no way is before one that keeps more',
      condition: ({ output }) => output.every((a, i) => output.every((b, j) => i >= j || PLACE[a] < PLACE[b])),
    },
  },
});

/** `stepWays`' type, which src/step-ways/step-ways.ts takes. */
export type StepWaysOf = Implementation<typeof stepWaysSpec>;
