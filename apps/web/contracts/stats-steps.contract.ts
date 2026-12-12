/**
 * Which row of a factory's Stats page's Steps tab the address selects (`stepRowKeyOf` and `selectedKeyOf`, apps/web,
 * src/lib/statsSteps.ts). The steps view answers a row per step and agent (`StatsSteps`, objects), so a row's key names both: the step,
 * then its agent after a dot, or the step alone where the row names no agent. A step is a node of a workflow, whose name holds no dot
 * (`NODE_NAME`, packages/agent-orchestrator/src/route/route-keys.ts), so the first dot of a key ends its step and no two rows share a
 * key. The key is the page's `row` search param: the row it names is selected, and the first row where it names none, or none the
 * range holds (a row of another range, or a key typed by hand), with the address left as it is.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a row of the steps view is keyed by: its step, and its agent, null where the step names none. */
export type StepRowNames = { readonly step: string; readonly agent: string | null };

/** A step's name as a workflow writes it: at least a character, and no dot. */
const aStep = (step: string) => step.length > 0 && !step.includes('.');

/** An agent's name, where the row has one: at least a character. */
const anAgent = (agent: string | null) => agent === null || agent.length > 0;

/** Whether the address's `row` names one of `keys`. */
const named = (keys: readonly string[], row: string | undefined) => row !== undefined && keys.includes(row);

const stepRowKeyOfSpec = spec<(row: StepRowNames) => string>({
  requires: ({ input: [row] }) => aStep(row.step) && anAgent(row.agent),
  ensures: {
    theStepAloneWithoutAnAgent: {
      description: 'A row that names no agent is keyed by its step alone',
      condition: ({ input: [row], output }) => row.agent !== null || output === row.step,
    },
    theStepThenItsAgent: {
      description: 'A row that names an agent is keyed by its step, a dot, then its agent',
      condition: ({ input: [row], output }) => row.agent === null || output === row.step + '.' + row.agent,
    },
  },
});

/** `stepRowKeyOf`'s type, which src/lib/statsSteps.ts takes. */
export type StepRowKeyOf = Implementation<typeof stepRowKeyOfSpec>;

const selectedKeyOfSpec = spec<(keys: readonly string[], row: string | undefined) => string | undefined>({
  requires: ({ input: [keys] }) => keys.every((key) => key.length > 0),
  ensures: {
    noneOfNoRows: {
      description: 'No row is selected exactly where the range holds no row',
      condition: ({ input: [keys], output }) => (keys.length === 0) === (output === undefined),
    },
    theRowTheAddressNames: {
      description: 'The row the address names is selected where the range holds it',
      condition: ({ input: [keys, row], output }) => !named(keys, row) || output === row,
    },
    theFirstRowOtherwise: {
      description: 'Where the address names no row the range holds, the first row is selected',
      condition: ({ input: [keys, row], output }) => named(keys, row) || output === keys.at(0),
    },
  },
});

/** `selectedKeyOf`'s type, which src/lib/statsSteps.ts takes. */
export type SelectedKeyOf = Implementation<typeof selectedKeyOfSpec>;
