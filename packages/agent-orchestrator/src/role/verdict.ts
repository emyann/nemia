/**
 * What a judged call becomes (`callVerdictOf`), proved by `contracts/access-verdict.contract.ts`: granted where the roles grant it, else
 * refused by the standing token the caller presented, whatever the modes, else refused at every mode where the person keeps the call
 * (`held`), else refused where the factory the request acts in, or the caller's own, is at `refuse`, else recorded. Pure.
 */
import type { CallVerdictOf } from '../../contracts/access-verdict.contract.ts';

export type { CallMode, CallModes, CallVerdict } from '../../contracts/access-verdict.contract.ts';

/**
 * What a call becomes, from the roles' judgement of it, who calls, the modes in force and the standing token presented.
 * @param answer What the roles bound to the caller answered of the request.
 * @param caller Who calls.
 * @param modes The mode of the factory the request acts in, and of the caller's own.
 * @param held Whether the person keeps the call (`heldBy`): refused unless a role grants it, at every mode.
 * @param token The name of the standing token the caller presented, or null where it presented none.
 */
export const callVerdictOf: CallVerdictOf = (answer, caller, modes, held, token) => {
  if (answer.decision === 'granted') return { kind: 'granted' };
  if (token !== null) return { kind: 'refused', by: 'token' };
  if (held) return { kind: 'refused', by: 'person' };
  if (modes.request === 'refuse') return { kind: 'refused', by: 'request' };
  if (modes.caller === 'refuse') return { kind: 'refused', by: 'caller' };
  return { kind: 'recorded' };
};
