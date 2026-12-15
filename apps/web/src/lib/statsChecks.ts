/**
 * The pure parts of the Checks tab of a factory's Stats page: the address key of a row, the test that sends a check to the strip under
 * the table, and the table's order. `checkKeyOf` and `alwaysQuick` are proved by `contracts/stats-checks.contract.ts`.
 */
import type { StatsChecks } from 'objects';
import type { AlwaysQuick, CheckKeyOf } from '../../contracts/stats-checks.contract.ts';

/** A row of the `checks` view. */
export type CheckRow = StatsChecks['checks'][number];

/** The longest a quick check's slowest tenth may start at, in ms. */
const QUICK_MS = 10_000;

/**
 * The address key of a row: its workflow, its step and its check joined by `/`, the step's row of all its checks ending at the step.
 * @param workflow The workflow's name.
 * @param step The step's name.
 * @param check The check's name, or null for all the step's checks together.
 */
export const checkKeyOf: CheckKeyOf = (workflow, step, check) =>
  check === null ? workflow + '/' + step : workflow + '/' + step + '/' + check;

/**
 * Whether a row leaves the table for the strip of the checks that always pass quickly.
 * @public tsverify proves it through this export.
 * @param check The check's name, or null for all the step's checks together.
 * @param refused The share of its tries it refused, from 0 to 1.
 * @param p90Ms The 90th percentile of the ms it ran, or null where none was measured.
 */
export const alwaysQuick: AlwaysQuick = (check, refused, p90Ms) => check !== null && refused === 0 && p90Ms !== null && p90Ms < QUICK_MS;

/** The step a row belongs to, as one string. */
const stepOf = (row: CheckRow) => `${row.workflow}/${row.step}`;

/**
 * The table's rows and the strip under it. Rows are grouped by workflow and step in the order first met, each step's named checks in
 * their order and then its all-checks row; the checks that always pass quickly leave the table, named once each with their runs summed.
 * @param checks The rows of the `checks` view.
 */
export function checksTableOf(checks: readonly CheckRow[]) {
  const quick = checks.filter((row) => alwaysQuick(row.check, row.refused, row.p90Ms));
  const kept = checks.filter((row) => !quick.includes(row));
  const rows = [...new Set(kept.map(stepOf))].flatMap((step) => {
    const of = kept.filter((row) => stepOf(row) === step);
    return [...of.filter((row) => row.check !== null), ...of.filter((row) => row.check === null)];
  });
  return {
    rows,
    quick: { names: [...new Set(quick.map((row) => row.check ?? ''))], runs: quick.reduce((sum, row) => sum + row.count, 0) },
  };
}
