/** The door of `duty/`: a duty a program of a run's factory holds, its machine, and what a run's duties say and keep waiting. */
export { OWN_DUTIES, dutyMove, dutyStands, dutyWriteRefusal } from './duty.ts';
export {
  dutiesHolding,
  dutiesIn,
  dutyAt,
  dutyServed,
  dutyWords,
  frozenDuties,
  heldNow,
  holdersOf,
  isLate,
  isOwed,
  owedBy,
  teardownOwes,
  type DutyHolders,
  type DutyTold,
} from './duties.ts';
export type { DutyAnswer, RunDuty } from './duty.model.ts';
