/**
 * The floor of an agent's call of the api (`floorOf`, proved by `contracts/token-floor.contract.ts`), after its roles: the level of
 * the factory the call acts in, and the gate rule (an answer to what waits on the person needs a rule the person confirmed at
 * `auto`, unless the caller's own harness asks the person). Pure: `floor.verb.ts` reads the levels, the wait and the list afresh on
 * each request.
 */
import type { FloorRefusalWord } from 'objects';
import type { FloorAnswer, FloorOf, FloorRefusal } from '../../contracts/token-floor.contract.ts';
import { atLeast } from '../level/level.ts';

export type { FloorAnswer, FloorCall, FloorRefusal } from '../../contracts/token-floor.contract.ts';

/** Whether two types are the same, both ways. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** The contract's words are `objects`' (`FLOOR_REFUSALS`): a word added to one and not the other does not compile. */
const REFUSALS_AGREE: Same<FloorRefusal, FloorRefusalWord> = true;
void [REFUSALS_AGREE];

/** The refusal for `reason`. */
const denied = (reason: FloorRefusal) => ({ decision: 'deny', reason }) satisfies FloorAnswer;

/**
 * The floor's answer for `call` held as `holder`: refused a write in a factory below the level the call needs, or an answer to what
 * waits on the person that no confirmed rule lets through and no prompt of the caller's asks; else allowed.
 * @param call The request as the floor reads it: its command's class, the level of the factory it acts in and the level it needs,
 *   whether it waits on the person and whether a confirmed rule lets it through.
 * @param holder The caller: whether its harness asks the person before each call.
 */
export const floorOf: FloorOf = (call, holder) => {
  if (call.class !== 'read' && call.level !== null && !atLeast(call.level, call.least)) return denied('below-level');
  if (call.class === 'answer' && call.waits && !call.ruled && !holder.asks) return denied('waits-on-person');
  return { decision: 'allow' };
};
