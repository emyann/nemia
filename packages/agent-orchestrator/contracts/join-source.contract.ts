/**
 * What a join waits for (agent-orchestrator, src/joined/join-source.ts, `joinSource`), read as its workflow loads: a join names one node
 * in `after:`, and that node is a split, a workflow node with `forEach:`, whose runs it waits for. Any other join is refused there, and
 * never left to a run that would wait for nothing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A node of the workflow as the join's check reads it: its name, and whether it starts a run for each item of a list (`splits`). */
export type JoinableNode = { readonly name: string; readonly splits: boolean };

/**
 * What the join waits for: the `split` named, or why it is `refused`: it names no node (`none`), more than one (`several`), one the
 * workflow does not have (`unknown`), or one that starts no run for each item of a list (`no split`).
 */
export type JoinSource =
  | { readonly kind: 'split'; readonly split: string }
  | { readonly kind: 'refused'; readonly why: 'none' | 'several' | 'unknown' | 'no split' };

const joinSourceSpec = spec<(after: readonly string[], nodes: readonly JoinableNode[]) => JoinSource>({
  ensures: {
    aJoinOfNothingIsRefused: {
      description: 'A join that names no node before it is refused, as one that waits for nothing',
      condition: ({ input: [after], output }) => (after.length === 0) === (output.kind === 'refused' && output.why === 'none'),
    },
    aJoinOfSeveralIsRefused: {
      description: 'A join that names more than one node is refused: it waits for the runs of one split',
      condition: ({ input: [after], output }) => after.length > 1 === (output.kind === 'refused' && output.why === 'several'),
    },
    anUnknownNodeIsRefused: {
      description: 'A join after a node the workflow does not have is refused as unknown, exactly then',
      condition: ({ input: [after, nodes], output }) =>
        after.length !== 1 || !nodes.some((n) => n.name === after.at(0)) === (output.kind === 'refused' && output.why === 'unknown'),
    },
    takenExactlyAfterASplit: {
      description: 'A join is taken exactly when the one node it names starts a run for each item of a list',
      condition: ({ input: [after, nodes], output }) =>
        (output.kind === 'split') === (after.length === 1 && nodes.some((n) => n.name === after.at(0) && n.splits)),
    },
    namesThatSplit: {
      description: 'The split a join is taken after is the node it names',
      condition: ({ input: [after], output }) => output.kind !== 'split' || output.split === after.at(0),
    },
  },
});

/** `joinSource`'s type, which src/joined/join-source.ts takes. */
export type JoinSourceOf = Implementation<typeof joinSourceSpec>;
