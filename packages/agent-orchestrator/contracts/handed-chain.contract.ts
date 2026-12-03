/**
 * The runs a run is handed through the runs it is handed (agent-orchestrator, src/start/handed-chain.ts, `handedChain`): worked out at
 * start, from the record of each run its `context` names, and frozen on its record as `handedThrough`, so a step of a run started by a
 * workflow node, or handed a run with `--from`, reads the folders of every run of the chain back to its first, and not of its parent
 * alone. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A run this one is handed through another: its id, and the run it came through, whose record named it. */
export type HandedThrough = { readonly run: string; readonly through: string };

/**
 * A run this one is handed as context, as the start read its record: its id, the runs its own `context` names, and the runs it was itself
 * handed through them (its own `handedThrough`, none on a record written before it was frozen).
 */
export type HandedParent = {
  readonly run: string;
  readonly context: readonly string[];
  readonly handedThrough: readonly HandedThrough[];
};

/** Whether `parent` is one of the runs `context` names. */
const handedDirectly = (context: readonly string[], parent: HandedParent) => context.includes(parent.run);

/** Whether `entry` is named by `parent`: in its own context, came through it, or in its own chain, through the run its chain says. */
const namedBy = (parent: HandedParent, entry: HandedThrough) =>
  (parent.context.includes(entry.run) && entry.through === parent.run) ||
  parent.handedThrough.some((h) => h.run === entry.run && h.through === entry.through);

/**
 * What is not proved here: that every run the records name is listed (completeness). The solver runs out of work on it, the filter over a
 * concatenation of the parents' lists, whatever its form tried; `src/start/handed-chain.test.ts` and the story of `test/route-send.test.ts`
 * hold it. What is proved is that nothing is listed that should not be.
 */
const handedChainSpec = spec<(self: string, context: readonly string[], parents: readonly HandedParent[]) => HandedThrough[]>({
  ensures: {
    neverItself: {
      description: 'A run is never handed itself through another',
      condition: ({ input: [self], output }) => output.every((e) => e.run !== self),
    },
    neverHandedTwiceOver: {
      description: 'A run handed directly is not listed again through another: its folders are given already',
      condition: ({ input: [, context], output }) => output.every((e) => !context.includes(e.run)),
    },
    namedByAParent: {
      description:
        "Every run listed is named by the record of a run this one is handed directly: in that run's context, through it, or in that run's own chain, through the run its chain says",
      condition: ({ input: [, context, parents], output }) =>
        output.every((e) => parents.some((p) => handedDirectly(context, p) && namedBy(p, e))),
    },
  },
});

/**
 * `handedChain`'s type, which `src/start/handed-chain.ts` takes: `self` the run being started, by its id; `context` the runs it is handed
 * directly; `parents` the record of each of them the start read (one it could not read is absent, and what it named is lost with it).
 */
export type HandedChain = Implementation<typeof handedChainSpec>;
