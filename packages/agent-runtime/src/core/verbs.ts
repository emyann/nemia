/** A person's verb asked of the lifecycle: where it is taken from, and where the next pass reads the task once it is journalled. */
import type { VerbMove } from '../../contracts/verbs.contract.ts';
import { VERBS, type LifecycleState } from './lifecycle.ts';

/**
 * The lifecycle's move for a person's verb: from the state the task stands in, the state the next pass reads once the verb is
 * journalled, or a refusal that names the verb and the state. The verb is taken exactly from its `from` states in `VERBS`.
 * @param verb The person's verb.
 * @param from The state the task stands in (`lifecycleOf` in `domain.ts`).
 */
export const verbMove: VerbMove = (verb, from) => {
  const found = VERBS.find((v) => v.verb === verb);
  const taken: readonly LifecycleState[] = found === undefined ? [] : found.from;
  if (found !== undefined && taken.includes(from)) return { to: found.to };
  return { refused: { verb, state: from } };
};
