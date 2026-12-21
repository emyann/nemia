/**
 * What a person's answers at a gate do to the changes a step proposed (agent-orchestrator, src/changes/choice.ts): the approval names
 * the items the person declined and the items they accepted outright, each by its applying node and its name in that node's list. An
 * item that widens access (a proposal whose changes the machinery judges `widens`) stands as no answer until it is named; every other
 * item not declined stands as a yes. Pure: the applying node reads its list from the closeout and the answers from the approval of the
 * gate in front of it, and hands both here; `nemia approve` hands every item listed behind the gate, whether each widens, the answers
 * typed and whether a person gives them, before it writes anything.
 *
 * `changesChosen` says, item by item and in the list's order, whether the node applies it, records it declined, or leaves it
 * unanswered. `answersRefused` says why an approval is refused before it is written: an answer naming no listed item, an item both
 * accepted and declined, a widening item left unanswered, or a widening item accepted by no person. What applying an item does to a
 * card is `contracts/card-act.contract.ts`'s, and to a proposal `contracts/gate-proposal.contract.ts`'s, never these laws'.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the applying node does with one item: applies it (a yes), records it declined (a no), or leaves it (a widening item no one
 * answered). */
export type ChangeChoice = 'apply' | 'decline' | 'unanswered';

/** One item a person answered at a gate: the applying node that reads its list, and the item's name in that list. */
export type ChangeNamed = { readonly node: string; readonly name: string };

/** One item of a node's list as the node reads it: its name, and whether it widens access. */
export type ChosenItem = { readonly name: string; readonly widens: boolean };

/** One item listed behind a gate: its node, its name, and whether it widens access. */
export type ListedItem = { readonly node: string; readonly name: string; readonly widens: boolean };

/** An approval's answers: the items it accepts outright, and the items it declines. */
export type GateAnswers = { readonly accepted: readonly ChangeNamed[]; readonly declined: readonly ChangeNamed[] };

/** A node's own answers, by item name: those accepted outright and those declined. */
export type NodeAnswers = { readonly accepted: readonly string[]; readonly declined: readonly string[] };

/**
 * Why an approval's answers are refused: an answer that names no listed item (`Unlisted`), an item both accepted and declined
 * (`Twice`), a widening item neither accepted nor declined (`Unanswered`), a widening item accepted by an approval no person gives
 * (`NotPerson`); with the item it names.
 */
export type AnswerRefusal = {
  readonly reason: 'Unlisted' | 'Twice' | 'Unanswered' | 'NotPerson';
  readonly node: string;
  readonly name: string;
};

/** The two name the same item. */
const same = (a: ChangeNamed, b: ChangeNamed) => a.node === b.node && a.name === b.name;

/** Some item of the lists behind the gate is the one the answer names. */
const namesAnItem = (d: ChangeNamed, items: readonly ListedItem[]) => items.some((i) => same(i, d));

/** The answer names `item`. */
const among = (item: ChangeNamed, answers: readonly ChangeNamed[]) => answers.some((a) => same(a, item));

/** Every answer of the approval names a listed item. */
const allListed = (items: readonly ListedItem[], a: GateAnswers) =>
  a.accepted.every((d) => namesAnItem(d, items)) && a.declined.every((d) => namesAnItem(d, items));

/** No item is both accepted and declined. */
const noneTwice = (a: GateAnswers) => a.accepted.every((d) => !among(d, a.declined));

/** Every widening item is accepted or declined. */
const wideningAnswered = (items: readonly ListedItem[], a: GateAnswers) =>
  items.every((i) => !i.widens || among(i, a.accepted) || among(i, a.declined));

/** No widening item is accepted, unless a person gives the approval. */
const wideningByPerson = (items: readonly ListedItem[], a: GateAnswers, byPerson: boolean) =>
  byPerson || items.every((i) => !i.widens || !among(i, a.accepted));

const changesChosenSpec = spec<(items: readonly ChosenItem[], answers: NodeAnswers) => readonly ChangeChoice[]>({
  ensures: {
    oneChoiceForEachItem: {
      description: 'The node makes exactly one choice for each item of its list, in the list’s order',
      condition: ({ input: [items], output }) => output.length === items.length,
    },
    aDeclinedItemIsRecordedNotApplied: {
      description: 'An item the person declined is recorded declined, and never applied',
      condition: ({ input: [items, answers], output }) =>
        items.every((it, i) => !answers.declined.includes(it.name) || output[i] === 'decline'),
    },
    aWideningItemNoOneAnsweredIsLeft: {
      description: 'An item that widens access, neither accepted nor declined, is left unanswered: never applied on a bare yes',
      condition: ({ input: [items, answers], output }) =>
        items.every(
          (it, i) => !it.widens || answers.declined.includes(it.name) || answers.accepted.includes(it.name) || output[i] === 'unanswered',
        ),
    },
    anItemOtherwiseIsApplied: {
      description:
        'An item not declined is applied where it widens nothing or the person accepted it, so declining none of a list that widens nothing applies all',
      condition: ({ input: [items, answers], output }) =>
        items.every(
          (it, i) => answers.declined.includes(it.name) || (it.widens && !answers.accepted.includes(it.name)) || output[i] === 'apply',
        ),
    },
  },
});
/** Whether the applying node applies, declines or leaves each item of its list, by the answers its gate gave for it. */
export type ChangesChosen = Implementation<typeof changesChosenSpec>;

const answersRefusedSpec = spec<(items: readonly ListedItem[], answers: GateAnswers, byPerson: boolean) => AnswerRefusal | null>({
  ensures: {
    aTakenApprovalKeepsEveryRule: {
      description:
        'An approval is taken only where every answer names a listed item, none is both accepted and declined, every widening item is answered, and only a person accepts one',
      condition: ({ input: [items, answers, byPerson], output }) =>
        output !== null ||
        (allListed(items, answers) && noneTwice(answers) && wideningAnswered(items, answers) && wideningByPerson(items, answers, byPerson)),
    },
    anApprovalKeepingEveryRuleIsTaken: {
      description:
        'An approval is refused only where an answer names no listed item, one is both accepted and declined, a widening item is unanswered, or an agent accepts one',
      condition: ({ input: [items, answers, byPerson], output }) =>
        output === null ||
        (output.reason === 'Unlisted' && !allListed(items, answers)) ||
        (output.reason === 'Twice' && !noneTwice(answers)) ||
        (output.reason === 'Unanswered' && !wideningAnswered(items, answers)) ||
        (output.reason === 'NotPerson' && !wideningByPerson(items, answers, byPerson)),
    },
    anUnlistedRefusalNamesAnUnlistedAnswer: {
      description: 'A refusal for an unlisted answer names one of the approval’s answers, and that one names no item behind the gate',
      condition: ({ input: [items, answers], output }) =>
        output === null ||
        output.reason !== 'Unlisted' ||
        ((among(output, answers.accepted) || among(output, answers.declined)) && !namesAnItem(output, items)),
    },
    aTwiceRefusalNamesAnItemAnsweredBothWays: {
      description: 'A refusal for an item answered twice names an item the approval both accepts and declines',
      condition: ({ input: [, answers], output }) =>
        output === null || output.reason !== 'Twice' || (among(output, answers.accepted) && among(output, answers.declined)),
    },
    anUnansweredRefusalNamesAWideningItemLeft: {
      description:
        'A refusal for an unanswered item names a listed item that widens access and that the approval neither accepts nor declines',
      condition: ({ input: [items, answers], output }) =>
        output === null ||
        output.reason !== 'Unanswered' ||
        (items.some((i) => i.widens && same(i, output)) && !among(output, answers.accepted) && !among(output, answers.declined)),
    },
    aNotPersonRefusalNamesAWideningItemAccepted: {
      description: 'A refusal for an approval no person gives names a listed widening item it accepts',
      condition: ({ input: [items, answers, byPerson], output }) =>
        output === null ||
        output.reason !== 'NotPerson' ||
        (!byPerson && items.some((i) => i.widens && same(i, output)) && among(output, answers.accepted)),
    },
  },
  open: ['output.reason', 'output.node', 'output.name'],
});
/** Why an approval's answers are refused, naming the item, or null where they are taken. */
export type AnswersRefused = Implementation<typeof answersRefusedSpec>;
