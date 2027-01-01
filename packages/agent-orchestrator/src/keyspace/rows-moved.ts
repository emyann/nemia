/** Which rows a whole list kept as rows writes over those held (`rowsMoved`), proved by `contracts/rows-moved.contract.ts`. Pure. */
import type { RowsMoved } from '../../contracts/rows-moved.contract.ts';

export type { KeptRow } from '../../contracts/rows-moved.contract.ts';

/**
 * What to write over the rows `held` so that they say the list `now`, and nothing else: none where it did not move.
 * @param held The rows the table holds, no two under one key.
 * @param now The list as it is now, no two rows under one key.
 */
export const rowsMoved: RowsMoved = (held, now) => ({
  put: now.filter((row) => !held.some((one) => one.key === row.key && one.text === row.text)),
  drop: held.filter((one) => !now.some((row) => row.key === one.key)).map((one) => one.key),
});
