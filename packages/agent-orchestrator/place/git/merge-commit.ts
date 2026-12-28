/**
 * Which commit of a base brought a branch's work in (`contracts/merge-commit.contract.ts`): what `report` measures a merged branch from.
 */
import type { MergeCommitOf } from '../../contracts/merge-commit.contract.ts';

/**
 * The first commit of the base's own line past a branch's tip that holds the tip, or null where none does.
 * @param line The base's commits past the tip, by first parent, the oldest first.
 * @param holding The base's commits past the tip, on any line, that hold it.
 */
export const mergeCommitOf: MergeCommitOf = (line, holding) => line.find((commit) => holding.includes(commit)) ?? null;
