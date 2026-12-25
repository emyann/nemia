/** What a join waits for, judged as its workflow loads, and the words of each refusal. Pure. */
import type { JoinSource, JoinSourceOf } from '../../contracts/join-source.contract.ts';

/**
 * What a join waits for, or why it is refused, as contracts/join-source.contract.ts proves.
 * @param after The nodes the join names in `after:`.
 * @param nodes Every node of the workflow, and whether it is a split.
 */
export const joinSource: JoinSourceOf = (after, nodes) => {
  const named = after.at(0);
  if (named === undefined) return { kind: 'refused', why: 'none' };
  if (after.length > 1) return { kind: 'refused', why: 'several' };
  if (!nodes.some((n) => n.name === named)) return { kind: 'refused', why: 'unknown' };
  return nodes.some((n) => n.name === named && n.splits) ? { kind: 'split', split: named } : { kind: 'refused', why: 'no split' };
};

/**
 * The sentence that refuses a join, naming the line to write.
 * @param join The join's name.
 * @param after The nodes it names in `after:`.
 * @param why Why it is refused.
 */
export function joinSourceRefusal(join: string, after: readonly string[], why: Extract<JoinSource, { kind: 'refused' }>['why']) {
  const line = 'Write `after:` with the one workflow node with `forEach:` whose runs it waits for';
  if (why === 'none') return `${join}: a join names no node before it, so it waits for nothing. ${line}.`;
  if (why === 'several') return `${join}: a join waits for the runs of one split, and its \`after:\` names ${after.length} nodes. ${line}.`;
  if (why === 'unknown') return `${join}: a join waits for the runs of ${after[0]}, and the workflow has no such node. ${line}.`;
  return `${join}: a join waits for the runs a split started, and ${after[0]} starts none. ${line}, or delete the join.`;
}
