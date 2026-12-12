/**
 * The Checks tab of a factory's Stats page (`checkKeyOf` and `alwaysQuick`, apps/web, src/lib/statsChecks.ts). A row of the `checks`
 * view (`StatsChecks`, objects) is one check of a workflow's step, or, where its check is null, all of that step's checks together. The
 * row the page selects is the address's `row`, so each row has a key of its own: its workflow, its step and its check, joined by `/`, the
 * step's row of all its checks ending at the step. Workflow and step names hold no `/` (a workflow's and a step's name is a slug), so a
 * key reads back to the row it was made of, a check's name holding a `/` included. A check that refused none of its runs and whose
 * slowest tenth starts under 10 seconds leaves the table for the strip under it, which names the checks that always pass quickly; the
 * row of a step's checks together never does.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The longest a quick check's slowest tenth may start at, in ms. */
const QUICK_MS = 10_000;

/** A workflow's or a step's name: not empty, and no `/` in it. */
const aName = (name: string) => name.length > 0 && !name.includes('/');

/** Where the key's first `/` stands, after the workflow. */
const firstCut = (key: string) => key.indexOf('/');

/** Where the key's second `/` stands, after the step; -1 where the key ends at the step. */
const secondCut = (key: string) => key.indexOf('/', firstCut(key) + 1);

const checkKeyOfSpec = spec<(workflow: string, step: string, check: string | null) => string>({
  requires: ({ input: [workflow, step, check] }) => aName(workflow) && aName(step) && (check === null || check.length > 0),
  ensures: {
    theWorkflowFirst: {
      description: 'A key starts with its workflow, up to its first /',
      condition: ({ input: [workflow], output }) => firstCut(output) === workflow.length && output.slice(0, firstCut(output)) === workflow,
    },
    theStepSecond: {
      description: "A key names its step after the workflow, up to the second / or the key's end",
      condition: ({ input: [, step], output }) => {
        const end = secondCut(output) === -1 ? output.length : secondCut(output);
        return output.slice(firstCut(output) + 1, end) === step;
      },
    },
    allChecksEndAtTheStep: {
      description: "The row of all a step's checks together is keyed by its workflow and step alone",
      condition: ({ input: [, , check], output }) => (secondCut(output) === -1) === (check === null),
    },
    theCheckLast: {
      description: "A named check's key ends with its name, after the second /",
      condition: ({ input: [, , check], output }) => check === null || output.slice(secondCut(output) + 1) === check,
    },
  },
});

/** `checkKeyOf`'s type, which src/lib/statsChecks.ts takes. */
export type CheckKeyOf = Implementation<typeof checkKeyOfSpec>;

const alwaysQuickSpec = spec<(check: string | null, refused: number, p90Ms: number | null) => boolean>({
  requires: ({ input: [, refused, p90Ms] }) => refused >= 0 && refused <= 1 && (p90Ms === null || p90Ms >= 0),
  ensures: {
    neverAStepWhole: {
      description: "The row of all a step's checks together stays in the table",
      condition: ({ input: [check], output }) => check !== null || !output,
    },
    onlyWhatNeverRefused: {
      description: 'A check that refused any of its runs stays in the table',
      condition: ({ input: [, refused], output }) => !output || refused === 0,
    },
    onlyWhatWasTimedQuick: {
      description: 'A check with no time measured, or whose slowest tenth starts at 10 seconds or later, stays in the table',
      condition: ({ input: [, , p90Ms], output }) => !output || (p90Ms !== null && p90Ms < QUICK_MS),
    },
    everyQuickPassGoesToTheStrip: {
      description: 'A named check that refused none of its runs, its slowest tenth starting under 10 seconds, goes to the strip',
      condition: ({ input: [check, refused, p90Ms], output }) =>
        output || check === null || refused !== 0 || p90Ms === null || p90Ms >= QUICK_MS,
    },
  },
});

/** `alwaysQuick`'s type, which src/lib/statsChecks.ts takes. */
export type AlwaysQuick = Implementation<typeof alwaysQuickSpec>;
