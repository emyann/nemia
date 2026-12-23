/**
 * Which of the things that wait on a person newly do (`arrivedOf`, proved by `contracts/arrivals.contract.ts`), by the board's motion rule
 * (`DESIGN.md`, *Motion*). The look's `useArrivals` holds what was seen and asks it.
 */
import type { ArrivedOf } from '../../contracts/arrivals.contract.ts';

export type { Seen } from '../../contracts/arrivals.contract.ts';

/**
 * The keys that have arrived: those that wait now and did not at the read before, or had arrived by then; none at the first read.
 * @param seen What was seen at the read before, or null at the first.
 * @param keys The keys that wait now.
 */
export const arrivedOf: ArrivedOf = (seen, keys) =>
  seen === null ? [] : keys.filter((key) => !seen.keys.includes(key) || seen.arrived.includes(key));
