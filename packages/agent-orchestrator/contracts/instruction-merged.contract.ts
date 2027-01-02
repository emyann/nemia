/**
 * Whether an upgrade merges a factory's instruction (agent-orchestrator, src/factory/upgrade/merge.ts, `instructionMerged`, asked of the
 * tree's `NEMIA.md` alone). An instruction is what a person says of their factory: a template gives one to a factory it makes, and never
 * later to one that was made without it. So where the template shipped none when the factory took it, the tree's side stands, written or
 * absent, and no conflict is asked over it; where the template's own was there to begin from, it merges as any file does. A switch onto
 * another template has no common base: an instruction the tree holds asks the person as today, and one it lacks is not brought.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a merge has of the instruction: whether the upgrade has a common base (false for a switch), whether that base holds one (false
 * for a switch), and whether the factory's tree does.
 */
export type InstructionHeld = { readonly common: boolean; readonly base: boolean; readonly ours: boolean };

const instructionMergedSpec = spec<(held: InstructionHeld) => 'merged' | 'kept'>({
  /** A switch has no base, so nothing is held in one. */
  requires: ({ input: [held] }) => held.common || !held.base,
  ensures: {
    neverArrives: {
      description:
        'A factory with no instruction, taken from a template that shipped none or another template, is given none by an upgrade',
      condition: ({ input: [held], output }) => held.base || held.ours || output === 'kept',
    },
    ownWordsStand: {
      description: 'An instruction written where the template shipped none stands as it is, with no conflict, once the template ships one',
      condition: ({ input: [held], output }) => !held.common || held.base || output === 'kept',
    },
    shippedMerges: {
      description: 'An instruction the factory took from its template merges three ways, one the person removed among them',
      condition: ({ input: [held], output }) => !held.base || output === 'merged',
    },
    switchAsks: {
      description: 'A switch onto another template merges the instruction the tree holds, so the person chooses',
      condition: ({ input: [held], output }) => held.common || !held.ours || output === 'merged',
    },
  },
});

/** `instructionMerged`'s type, which src/factory/upgrade/merge.ts takes. */
export type InstructionMergedOf = Implementation<typeof instructionMergedSpec>;
