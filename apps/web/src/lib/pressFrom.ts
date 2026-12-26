import type { PressFrom } from '../../contracts/press-from.contract.ts';

/**
 * Where a press of a fix starts: the place of the first of its commands the api has not taken as it would be sent now, past the last
 * where it has taken them all.
 * @param asks The request of each command, whole, as one text, in order.
 * @param taken Those the api took, in order.
 */
export const pressFrom: PressFrom = (asks, taken) => {
  const first = asks.findIndex((ask, at) => at >= taken.length || taken.at(at) !== ask);
  return first === -1 ? asks.length : first;
};
