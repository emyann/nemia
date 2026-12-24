/**
 * A RunList's `?fieldSelector=` on a finished run's outcome (agent-orchestrator, src/run-list/run-list.ts, `runOutcomeSelector`; no code
 * yet), beside the one on its state (`runStateSelector`, contracts/run-state-selector.contract.ts), as Kubernetes spells a field
 * selector: one field, `status.outcome`, how a finished run ended (`RUN_OUTCOMES`: `succeeded`, `failed`, `cancelled`, `undecided`,
 * `pruned`), with one of Kubernetes' three operators — `=` and `==`, which mean the same, and `!=`. One term, on either field:
 * Kubernetes chains terms with a comma, which this list still refuses. Anything else is no selector of it (null), which the door
 * refuses `Invalid`.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { RunOutcome } from 'objects';
import type { RunOwesSelector } from './run-owes-selector.contract.ts';
import type { RunStateSelector } from './run-state-selector.contract.ts';

/** What a selector on the outcome asks: the finished runs that ended `outcome` (`equal`), or every run but those (`!equal`). */
export type RunOutcomeSelector = { readonly outcome: RunOutcome; readonly equal: boolean };

/** A selector of the runs' list: on the run's state, on a finished run's outcome, or on what a run owes. `run-list.ts` re-exports it. */
export type RunSelector = RunStateSelector | RunOutcomeSelector | RunOwesSelector;

/** The field the outcome is selected by. */
const FIELD = 'status.outcome';

/** Whether `word` is a finished run's outcome. */
const isOutcome = (word: string) =>
  word === 'succeeded' || word === 'failed' || word === 'cancelled' || word === 'undecided' || word === 'pruned';

/** Whether `text` is the field, `operator`, then an outcome. */
const spelled = (text: string, operator: string) =>
  text.startsWith(FIELD + operator) && isOutcome(text.slice(FIELD.length + operator.length));

const runOutcomeSelectorSpec = spec<(text: string) => RunOutcomeSelector | null>({
  ensures: {
    eachSpellingTaken: {
      description: 'status.outcome, then =, == or !=, then an outcome, is a selector of the list',
      condition: ({ input: [text], output }) => !(spelled(text, '=') || spelled(text, '==') || spelled(text, '!=')) || output !== null,
    },
    readAsSpelled: {
      description:
        'A selector taken says the outcome its text names, and takes the runs that ended so exactly where its operator is = or ==',
      condition: ({ input: [text], output }) =>
        output === null ||
        (output.equal
          ? text === FIELD + '=' + output.outcome || text === FIELD + '==' + output.outcome
          : text === FIELD + '!=' + output.outcome),
    },
  },
});

/** `runOutcomeSelector`'s type, which `src/run-list/run-list.ts` takes: the selector `text` spells, or null where it spells none. */
export type RunOutcomeSelectorOf = Implementation<typeof runOutcomeSelectorSpec>;
