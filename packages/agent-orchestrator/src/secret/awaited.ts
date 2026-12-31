/** Which uses of a factory's Secrets await a value. Pure. */
import type { AwaitedUses } from '../../contracts/secret-awaited.contract.ts';

/**
 * The uses of `uses` whose key has no value, in the order met (`secret-awaited.contract.ts`): what a read of a Secret, the answer of a
 * removal and the pass that holds a step all ask.
 * @param set Each key that has a value.
 * @param uses Each place that names a key.
 */
export const awaitedUses: AwaitedUses = (set, uses) =>
  uses.filter((use) => !set.some((key) => key.name === use.name && key.key === use.key));
