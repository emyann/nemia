import type { CauseCode } from 'objects';

/** A problem of a check, as the contract of the edit holds it (`contracts/step-edit.contract.ts`). */
type Placeable = {
  readonly step: string | null;
  readonly key: string | null;
  readonly line: number | null;
  readonly column: number | null;
  readonly reason: CauseCode;
  readonly message: string;
  readonly fix: string | null;
  readonly hint: string | null;
};

/**
 * The problems from the first line down, those of one line in the order they came.
 * @param problems Problems each of a line.
 */
export const byLine = (problems: readonly Placeable[]) => {
  const sorted: Placeable[] = [...problems].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  return sorted;
};
