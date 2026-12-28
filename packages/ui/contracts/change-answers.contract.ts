/**
 * What a person has said so far of the changes a step proposes (`changeSaid`, src/facts/changeAnswers.ts), before the approval that sends
 * it: the keys declined and the keys accepted, plain lists, so the state of a view is data a surface can write down. A change that widens
 * access takes a yes or a no and starts with neither; any other is a yes until it is declined, and its yes is said by neither list. How a
 * change then stands is the press's to say (`standingOf`, apps/web/contracts/gate-press.contract.ts), which asks that no change is in
 * both lists: that is held here. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The changes answered so far, each by its key (`<node>/<name>`): those said no to, and those that widen access said yes to. */
export type ChangeAnswers = { readonly declined: readonly string[]; readonly accepted: readonly string[] };

/** What is said of one change: yes, no, or nothing any more. */
export type ChangeWord = 'yes' | 'no' | null;

/** Whether the two lists name the same keys, `key` left out. */
const sameBut = (key: string, before: readonly string[], after: readonly string[]) =>
  before.every((one) => one === key || after.includes(one)) && after.every((one) => one === key || before.includes(one));

const changeSaidSpec = spec<(answers: ChangeAnswers, key: string, word: ChangeWord) => ChangeAnswers>({
  ensures: {
    acceptedExactlyByAYes: {
      description: 'The change is accepted exactly when it is said yes to, whatever was said of it before',
      condition: ({ input: [, key, word], output }) => output.accepted.includes(key) === (word === 'yes'),
    },
    declinedExactlyByANo: {
      description: 'The change is declined exactly when it is said no to, so it is never both',
      condition: ({ input: [, key, word], output }) => output.declined.includes(key) === (word === 'no'),
    },
    noOtherIsTouched: {
      description: 'What was said of every other change stands as it was',
      condition: ({ input: [answers, key], output }) =>
        sameBut(key, answers.declined, output.declined) && sameBut(key, answers.accepted, output.accepted),
    },
  },
});

/** `changeSaid`'s type: the answers once `word` is said of the change `key`. */
export type ChangeSaid = Implementation<typeof changeSaidSpec>;
