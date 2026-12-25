/**
 * Where a join stands (agent-orchestrator, src/joined/joined.ts, `partsJoined`): a join waits for the runs the split before it started,
 * and is judged afresh from those runs on every pass until it has passed. It reads each part's run as every other wait on a run does
 * (`waitStanding`, contracts/waited-run.contract.ts): a part is done once its own run succeeded, and a part a person released
 * (`nemia release <run>`) is passed over and told apart. It reads direct parts alone: a part that split its own work and wants it counted
 * has a join of its own, and its run is not over before it.
 *
 * A join waits on a person while a part not released never succeeds without one, or asks one something now. Its other parts go on: what
 * they come to is counted while the person is asked.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WaitStanding } from './waited-run.contract.ts';

/**
 * A part of a split, as its join reads it: the part's name (`part`), the run started for it (`run`), where a wait on that run stands
 * (`standing`), and whether that run asks something of a person now (`asks`).
 */
export type JoinedPart = { readonly part: string; readonly run: string; readonly standing: WaitStanding; readonly asks: boolean };

/**
 * Where the join stands: `joined`, it has passed; `yours`, a part of it waits on a person; or `waiting` on its parts. `done` counts the
 * parts whose run succeeded, `released` those a person released, `of` every part, and `asking` holds the runs of the parts that wait on a
 * person, in the order of the split.
 */
export type JoinStanding = {
  readonly kind: 'joined' | 'yours' | 'waiting';
  readonly done: number;
  readonly released: number;
  readonly of: number;
  readonly asking: readonly string[];
};

/** The part no longer keeps its join: its run succeeded, or a person released it. */
const over = (p: JoinedPart) => p.standing.kind === 'released';

/** The part's run succeeded. */
const succeeded = (p: JoinedPart) => p.standing.kind === 'released' && p.standing.by === 'succeeded';

/** The part was released by a person's hand. */
const byHand = (p: JoinedPart) => p.standing.kind === 'released' && p.standing.by === 'hand';

/** The part keeps its join, and needs a person: its run never succeeds without one, or asks one something now. */
const needsAPerson = (p: JoinedPart) => p.standing.kind === 'yours' || (p.standing.kind === 'waiting' && p.asks);

const partsJoinedSpec = spec<(parts: readonly JoinedPart[]) => JoinStanding>({
  ensures: {
    joinedExactlyWhenEveryPartIsOver: {
      description: 'A join passes exactly when every part of it succeeded or was released, so a split of no parts passes at once',
      condition: ({ input: [parts], output }) => (output.kind === 'joined') === parts.every(over),
    },
    yoursExactlyWhenAPartNeedsAPerson: {
      description:
        'A join waits on a person exactly when a part nobody released failed, was called off, is missing, or asks a person something',
      condition: ({ input: [parts], output }) => (output.kind === 'yours') === parts.some(needsAPerson),
    },
    namesEachPartThatAsks: {
      description: 'A join names the run of each part that waits on a person, in the order of the split, and no other',
      condition: ({ input: [parts], output }) => {
        const asking = parts.filter(needsAPerson);
        return output.asking.length === asking.length && asking.every((p, i) => output.asking.at(i) === p.run);
      },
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
