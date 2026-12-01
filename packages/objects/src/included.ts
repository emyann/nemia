import type { IncludedOf } from '../contracts/included.contract.ts';

/**
 * Which parts a fuller read answers: the ones `asked` names, the read's `defaults` where it names none, or a refusal naming the first
 * name that is no part of the read. Pure.
 *
 * @param asked The names `?include=` lists (`fieldsNamed`), or null where the query was not given.
 * @param parts Every part the read has.
 * @param defaults The parts a call answers where it names none: a subset of `parts`.
 */
export const includedOf: IncludedOf = (asked, parts, defaults) => {
  const unknown = asked?.find((name) => !parts.includes(name));
  if (unknown !== undefined) return { kind: 'refused', unknown };
  return { kind: 'included', parts: asked === null || asked.length === 0 ? defaults : asked };
};
