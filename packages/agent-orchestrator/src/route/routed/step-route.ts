/**
 * What a step says of its run's routing, as data: the route it took, the one it proposes at its gate, or the condition that passed it by
 * and the route that condition took. The one decision both the served step and the sentence a person reads are worded from. Pure.
 */
import type { StepRouteOf } from '../../../contracts/step-route.contract.ts';

export type { RouteBefore, StepRouteSaid } from '../../../contracts/step-route.contract.ts';

/**
 * What a step says of its run's routing on this pass, or null where it says nothing of it.
 * @param facts The step's word, the route it answered, and the condition it stands behind with that condition's route.
 */
export const stepRoute: StepRouteOf = ({ word, answer, before }) => {
  if (word === 'skipped') return before === null ? null : { kind: 'skipped', condition: before.condition, route: before.route };
  if (answer === null) return null;
  if (word === 'awaiting approval') return { kind: 'proposes', route: answer.route, by: answer.by };
  if (word === 'verified' || word === 'unverified' || word === 'pending') return { kind: 'took', route: answer.route, by: answer.by };
  return null;
};
