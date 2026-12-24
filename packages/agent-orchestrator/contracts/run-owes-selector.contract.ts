/**
 * A RunList's `?fieldSelector=` on what a run owes (agent-orchestrator, src/run-list/run-list.ts, `runOwesSelector`; no code yet), beside
 * those on its state and its outcome: one field, `status.owes`, the duties asked of the run's factory's programs and not done, with
 * Kubernetes' `=`, `==` and `!=`, and a duty's name. A program follows the runs that owe it a duty with it. A name no run owes selects none;
 * it is no refusal, since the list cannot know which duties a run holds.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a selector on what is owed asks: the runs that owe `owes` (`equal`), or every run but those (`!equal`). */
export type RunOwesSelector = { readonly owes: string; readonly equal: boolean };

/** The field the duties owed are selected by. */
const FIELD = 'status.owes';

/** Whether `word` can name a duty: it is not empty, opens on no operator's `=`, and holds no comma, which another term would follow. */
const isName = (word: string) => word !== '' && !word.startsWith('=') && !word.includes(',');

/** Whether `text` is the field, `operator`, then a name. */
const spelled = (text: string, operator: string) =>
  text.startsWith(FIELD + operator) && isName(text.slice(FIELD.length + operator.length));

const runOwesSelectorSpec = spec<(text: string) => RunOwesSelector | null>({
  ensures: {
    equalTaken: {
      description: 'status.owes= then a name is a selector of the list',
      condition: ({ input: [text], output }) => !spelled(text, '=') || output !== null,
    },
    doubledEqualTaken: {
      description: 'status.owes== then a name is a selector of the list',
      condition: ({ input: [text], output }) => !spelled(text, '==') || output !== null,
    },
    differentTaken: {
      description: 'status.owes!= then a name is a selector of the list',
      condition: ({ input: [text], output }) => !spelled(text, '!=') || output !== null,
    },
    readAsSpelled: {
      description: 'A selector taken says the duty its text names, and takes the runs that owe it exactly where its operator is = or ==',
      condition: ({ input: [text], output }) =>
        output === null ||
        (isName(output.owes) &&
          (output.equal
            ? text === FIELD + '=' + output.owes || text === FIELD + '==' + output.owes
            : text === FIELD + '!=' + output.owes)),
    },
  },
});

/** `runOwesSelector`'s type, which `src/run-list/run-list.ts` takes: the selector `text` spells, or null where it spells none. */
export type RunOwesSelectorOf = Implementation<typeof runOwesSelectorSpec>;
