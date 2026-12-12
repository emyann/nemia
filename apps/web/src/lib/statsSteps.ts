/**
 * Which row of a factory's Stats page's Steps tab the address selects: a row's key, and the key the page selects. Both are proved by
 * `contracts/stats-steps.contract.ts`.
 */
import type { SelectedKeyOf, StepRowKeyOf } from '../../contracts/stats-steps.contract.ts';

/**
 * A row's key in the address: its step, then a dot and its agent where it names one.
 * @param row The row's step, and its agent or null.
 */
export const stepRowKeyOf: StepRowKeyOf = (row) => (row.agent === null ? row.step : row.step + '.' + row.agent);

/**
 * The key of the row the page selects: the one the address names where the range holds it, else the first, else none.
 * @param keys The keys of the range's rows, in their order.
 * @param row The address's `row`, or undefined.
 */
export const selectedKeyOf: SelectedKeyOf = (keys, row) => (row !== undefined && keys.includes(row) ? row : keys.at(0));
