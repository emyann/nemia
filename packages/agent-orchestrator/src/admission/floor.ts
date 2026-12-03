/**
 * The floor of an agent's call of the api (`floorOf`, proved by `contracts/token-floor.contract.ts`), after its roles: the narrowing of a
 * standing token, the level of the factory the call acts in, and the gate rule (an answer to what waits on the person needs a rule the
 * person confirmed at `auto`, unless the caller's own harness asks the person). Pure: `floor.verb.ts` reads the levels, the wait and the
 * list afresh on each request.
 */
import type { FloorNarrowingWord, FloorRefusalWord } from 'objects';
import type { FloorAnswer, FloorCall, FloorNarrowing, FloorOf, FloorRefusal } from '../../contracts/token-floor.contract.ts';
import { atLeast } from '../level/level.ts';

export type { FloorAnswer, FloorCall, FloorRefusal } from '../../contracts/token-floor.contract.ts';

/** Whether two types are the same, both ways. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** The contract's words are `objects`' (`FLOOR_NARROWINGS`, `FLOOR_REFUSALS`): a word added to one and not the other does not compile. */
const NARROWINGS_AGREE: Same<FloorNarrowing, FloorNarrowingWord> = true;
const REFUSALS_AGREE: Same<FloorRefusal, FloorRefusalWord> = true;
void [NARROWINGS_AGREE, REFUSALS_AGREE];

/** The refusal for `reason`. */
const denied = (reason: FloorRefusal) => ({ decision: 'deny', reason }) satisfies FloorAnswer;

/** Whether the class `c` is above the narrowing `n`: anything but a read above `read`, an answer, an ask or none above `act`. */
const above = (c: FloorCall['class'], n: FloorNarrowing | null) => n !== null && c !== 'read' && (n === 'read' || c !== 'act');

/**
 * The floor's answer for `call` held as `holder`: refused above a token's narrowing, a write in a factory below the level the call
 * needs, or an answer to what waits on the person that no confirmed rule lets through and no prompt of the caller's asks; else allowed.
 * @param call The request as the floor reads it: its command's class, the level of the factory it acts in and the level it needs,
 *   whether it waits on the person and whether a confirmed rule lets it through.
 * @param holder The caller: a standing token's narrowing, and whether its harness asks the person before each call.
 */
export const floorOf: FloorOf = (call, holder) => {
  if (above(call.class, holder.narrowed)) return denied('narrowed');
  if (call.class !== 'read' && call.level !== null && !atLeast(call.level, call.least)) return denied('below-level');
  if (call.class === 'answer' && call.waits && !call.ruled && !holder.asks) return denied('waits-on-person');
  return { decision: 'allow' };
};
