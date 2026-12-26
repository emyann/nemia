/** What opens a step's page on a field of its closeout, for a view that may have cut it for want of room. */
import type { FieldAt } from '@/lib/factoryAddress';
import type { OutChip } from '@/lib/stepChips';
import type { StepPartModel } from '@/lib/stepPart';

/** Opens the page of the step it is handed at a field; null where what is drawn is the whole already, and nothing is cut. */
export type OpensField = ((step: string, at: FieldAt) => void) | null;

/**
 * What opens the whole of a field a chip draws (`ViewContext`'s `readAll`).
 * @param opens What opens a step's page at a field; null where there is no other whole.
 * @param step The step whose closeout the chip is of.
 * @param chip The chip.
 * @param part The step's part, for the thing it makes.
 */
export const readAllOf = (opens: OpensField, step: string, chip: OutChip, part: StepPartModel) =>
  opens && ((field: string) => opens(step, { chip, field, thing: part.gave === 'none' ? null : part.gave.thing }));
