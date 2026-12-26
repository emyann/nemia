/**
 * What a step says of its run's routing, as data: the route it took, the one it proposes at its gate, or the condition that passed it by
 * and the route that condition took. The one decision both the served step and the sentence a person reads are worded from. Pure.
 */
import { stepMeaningOf } from '../../step-meaning/step-meaning.ts';
import type { StepRouteOf } from '../../../contracts/step-route.contract.ts';

export type { RouteBefore, StepRouteSaid } from '../../../contracts/step-route.contract.ts';

/**
 * What a step says of its run's routing on this pass, or null where it says nothing of it.
 * @param facts The step's word, the route it answered, and the condition it stands behind with that condition's route.
 */
export const stepRoute: StepRouteOf = (facts) => {
  const { answer, before } = facts;
  const means = stepMeaningOf(facts.word);
  if (means.follows === 'passes') return before === null ? null : { kind: 'skipped', condition: before.condition, route: before.route };
  if (answer === null) return null;
  if (means.atGate) return { kind: 'proposes', route: answer.route, by: answer.by };
  if (means.checkPassed || means.onItsWord || means.atWork === 'unfiled') return { kind: 'took', route: answer.route, by: answer.by };
  return null;
};
