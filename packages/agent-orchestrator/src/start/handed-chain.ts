/**
 * The runs a run is handed through the runs it is handed (`handedChain`), worked out once at start and frozen on its record as
 * `handedThrough`, so each step reads the folders of every run of the chain back to its first. Pure; its laws are
 * `contracts/handed-chain.contract.ts`.
 */
import type { HandedChain } from '../../contracts/handed-chain.contract.ts';

/**
 * Each run the runs `context` name are themselves handed, in their `context` or their own `handedThrough`, once, through the run whose
 * record named it, but the run `self` and those `context` hands directly.
 *
 * @param self The run being started, by its id.
 * @param context The runs it is handed directly, by id.
 * @param parents The record of each of them, as the start read it.
 */
export const handedChain: HandedChain = (self, context, parents) => {
  const named = parents
    .filter((parent) => context.includes(parent.run))
    .flatMap((parent) => [
      ...parent.context.map((run) => ({ run, through: parent.run })),
      ...parent.handedThrough.map((h) => ({ run: h.run, through: h.through })),
    ])
    .filter((entry) => entry.run !== self && !context.includes(entry.run));
  return named.filter((entry, at) => !named.slice(0, at).some((e) => e.run === entry.run));
};
