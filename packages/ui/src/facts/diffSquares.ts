/**
 * How a diff's five squares are shared between what it adds and what it removes (`squaresOf`), as an object chip draws them beside its
 * `+n −n`; proved by `contracts/diff-squares.contract.ts`. Pure.
 */
import type { SquaresOf } from '../../contracts/diff-squares.contract.ts';

/**
 * The squares each tint fills: each count's share of five, rounded, with a count of something keeping at least one square, so a
 * removal beside a large addition is never hidden, and a count of nothing none.
 * @public tsverify proves it through this export.
 * @param added The lines added.
 * @param removed The lines removed.
 */
export const squaresOf: SquaresOf = (added: number, removed: number) => {
  if (removed === 0) return { added: added === 0 ? 0 : 5, removed: 0 };
  if (added === 0) return { added: 0, removed: 5 };
  const share = Math.round((5 * added) / (added + removed));
  const kept = Math.min(4, Math.max(1, share));
  return { added: kept, removed: 5 - kept };
};
