/**
 * Where a join stands (agent-orchestrator, src/joined/joined.ts, `partsJoined`): a join waits for the runs the split before it started,
 * and is judged afresh from those runs on every pass until it has passed. It reads each part's run as every other wait on a run does
 * (`waitStanding`, contracts/waited-run.contract.ts): a part is done once its own run succeeded, and a part a person released
 * (`nemia release <run>`) is passed over and told apart. It reads direct parts alone: a part that split its own work and wants it counted
 * has a join of its own, and its run is not over before it.
 *
 * A part that asks a person something on its own account — at its gate, on a question, out of rounds, over its budget, its check refused —
 * is that run's to say: the join goes on waiting, and only names it. The join asks the person itself for a part that is stopped: its run
 * did not succeed and is over, so nothing but a retry or a release by a person moves it, and no list says so but the join. Whether a run
 * asks or is over is its state in the list (`kindOf`, contracts/waits-on-you.contract.ts), since its status alone cannot tell: a run whose
 * check was refused reads `failed` and still waits on a person, and one whose session failed reads `failed` and waits on nobody.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunState } from 'objects';
import type { WaitStanding } from './waited-run.contract.ts';

/**
 * A part of a split, as its join reads it: the part's name (`part`), the run started for it (`run`), where a wait on that run stands
 * (`standing`), and that run's own state in the list (`state`), null where the store has none for it.
 */
export type JoinedPart = {
  readonly part: string;
  readonly run: string;
  readonly standing: WaitStanding;
  readonly state: RunState | null;
};

/**
 * Where the join stands: `joined`, it has passed; `yours`, it asks a person what becomes of a stopped part; or `waiting` on its parts.
 * `done` counts the parts whose run succeeded, `released` those a person released, `of` every part. `stopped` holds the runs of the parts
 * the join asks about, and `asking` those that ask a person on their own account, each in the order of the split.
 */
export type JoinStanding = {
  readonly kind: 'joined' | 'yours' | 'waiting';
  readonly done: number;
  readonly released: number;
  readonly of: number;
  readonly stopped: readonly string[];
  readonly asking: readonly string[];
};

/** The part no longer keeps its join: its run succeeded, or a person released it. */
const over = (p: JoinedPart) => p.standing.kind === 'released';

/** The part's run succeeded. */
const succeeded = (p: JoinedPart) => p.standing.kind === 'released' && p.standing.by === 'succeeded';

/** The part was released by a person's hand. */
const byHand = (p: JoinedPart) => p.standing.kind === 'released' && p.standing.by === 'hand';

/**
 * The part is stopped: nobody released it, and its run failed, was called off or is missing, and is over. A run the store has no state for
 * counts as over, so that no such part waits with nobody asked.
 */
const isStopped = (p: JoinedPart) =>
  p.standing.kind === 'yours' && (p.standing.why === 'missing' || p.state === 'finished' || p.state === null);

/** The part's own run waits on a person, and the part keeps its join without being stopped. */
const asksItself = (p: JoinedPart) => !over(p) && !isStopped(p) && p.state === 'waiting';

/** Whether `runs` names the run of each of `parts`, in their order, and no other. */
const names = (runs: readonly string[], parts: readonly JoinedPart[]) =>
  runs.length === parts.length && parts.every((p, i) => runs.at(i) === p.run);

const partsJoinedSpec = spec<(parts: readonly JoinedPart[]) => JoinStanding>({
  ensures: {
    joinedExactlyWhenEveryPartIsOver: {
      description: 'A join passes exactly when every part of it succeeded or was released, so a split of no parts passes at once',
      condition: ({ input: [parts], output }) => (output.kind === 'joined') === parts.every(over),
    },
    yoursExactlyWhenAPartIsStopped: {
      description: 'A join asks a person exactly when a part nobody released failed, was called off or is missing, and its run is over',
      condition: ({ input: [parts], output }) => (output.kind === 'yours') === parts.some(isStopped),
    },
    aPartThatAsksForItselfLeavesItWaiting: {
      description: 'A join none of whose parts is stopped goes on waiting while one of them asks a person on its own account',
      condition: ({ input: [parts], output }) => parts.some(isStopped) || !parts.some(asksItself) || output.kind === 'waiting',
    },
    namesEachStoppedPart: {
      description: 'A join names the run of each part it asks a person about, in the order of the split, and no other',
      condition: ({ input: [parts], output }) => names(output.stopped, parts.filter(isStopped)),
    },
    namesEachPartThatAsksForItself: {
      description:
        'A join names apart the run of each part that waits on a person on its own account, in the order of the split, and no other',
      condition: ({ input: [parts], output }) => names(output.asking, parts.filter(asksItself)),
    },
    countsTheDone: {
      description: 'A join counts as done the parts whose own run succeeded, and those alone',
      condition: ({ input: [parts], output }) => output.done === parts.filter(succeeded).length,
    },
    countsTheReleased: {
      description: 'A join counts apart, as released, the parts a person released that had not succeeded',
      condition: ({ input: [parts], output }) => output.released === parts.filter(byHand).length,
    },
    countsOfEveryPart: {
      description: 'A join counts out of every part its split started, whatever became of it',
      condition: ({ input: [parts], output }) => output.of === parts.length,
    },
  },
});

/** `partsJoined`'s type, which src/joined/joined.ts takes: where a join over these parts stands. */
export type PartsJoined = Implementation<typeof partsJoinedSpec>;
