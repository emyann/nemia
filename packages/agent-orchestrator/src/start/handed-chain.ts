/**
 * The runs a run is handed through the runs it is handed (`handedChain`), worked out once at start and frozen on its record as
 * `handedThrough`, so each step reads the folders of every run of the chain back to its first. Pure; its laws are
 * `contracts/handed-chain.contract.ts`.
 */
import type { HandedChain } from '../../contracts/handed-chain.contract.ts';

/**
 * Each run the runs `context` name are themselves handed, in their `context` or their own `handedThrough`, through the run whose record
 * named it, but the run `self` and those `context` hands directly. A run two records name is listed twice; the filing reads each once
 * (`handedRunsAt`).
 *
 * @param self The run being started, by its id.
 * @param context The runs it is handed directly, by id.
 * @param parents The record of each of them, as the start read it.
 */
export const handedChain: HandedChain = (self, context, parents) => {
  const direct = parents.filter((parent) => context.includes(parent.run));
  const contexts = direct.flatMap((parent) => parent.context.map((run) => ({ run, through: parent.run })));
  const chains = direct.flatMap((parent) => parent.handedThrough);
  return [...contexts, ...chains].filter((entry) => entry.run !== self && !context.includes(entry.run));
};
