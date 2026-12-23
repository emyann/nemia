import type { FactoryApplyOf } from '../../../contracts/factory-apply.contract.ts';

/**
 * Where the last change filed to a factory stands, off what its object says: still being applied until the controller has read it,
 * then held or applied.
 * @param read What of the factory's object says so: whether it is made from a template, its generation, the one last read, and the
 * status of its `Applied` condition.
 */
export const factoryApply: FactoryApplyOf = (read) => {
  if (!read.templated) return 'applied';
  const applying = read.observed === null ? read.applied === null : read.observed < read.generation;
  if (applying) return 'applying';
  return read.applied === 'False' ? 'held' : 'applied';
};
