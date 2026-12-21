/**
 * What a person's choices at a gate do to the changes a step proposed (agent-orchestrator, src/changes/choice.ts): the approval names
 * the items the person declined, each by its applying node and its name in that node's list, and every other item stands as a yes.
 * Pure: the applying node reads its list from the closeout and the declines from the approval of the gate in front of it, and hands
 * both here; `nemia approve` hands every list behind the gate and the declines typed, before it writes anything.
 *
 * `changesChosen` says, item by item and in the list's order, whether the node applies it or records it declined. `declineRefused`
 * says which decline names no item behind the gate, so the approval is refused before it is written. What applying an item does to a
 * card (filed, written, removed or left) is `contracts/card-act.contract.ts`'s, never these laws'.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the applying node does with one item: applies it (a yes), or records it declined on the run (a no). */
export type ChangeChoice = 'apply' | 'decline';

/** One item a person declined at a gate: the applying node that reads its list, and the item's name in that list. */
export type ChangeDecline = { readonly node: string; readonly name: string };

/** The item's name in its list is among the names the person declined for its node. */
const isDeclined = (name: string, declined: readonly string[]) => declined.includes(name);

/** Some item of the lists behind the gate is the one the decline names: its node and its name. */
const namesAnItem = (d: ChangeDecline, items: readonly ChangeDecline[]) => items.some((i) => i.node === d.node && i.name === d.name);

const changesChosenSpec = spec<(names: readonly string[], declined: readonly string[]) => readonly ChangeChoice[]>({
  ensures: {
    oneChoiceForEachItem: {
      description: 'The node makes exactly one choice for each item of its list, in the list’s order',
      condition: ({ input: [names], output }) => output.length === names.length,
    },
    aDeclinedItemIsRecordedNotApplied: {
      description: 'An item the person declined is recorded declined, and never applied',
      condition: ({ input: [names, declined], output }) =>
        names.every((n, i) => !isDeclined(n, declined) || output[i] === 'decline'),
    },
    anItemNotDeclinedIsApplied: {
      description: 'Every item the person did not decline stands as a yes and is applied, so declining none applies all',
      condition: ({ input: [names, declined], output }) =>
        names.every((n, i) => isDeclined(n, declined) || output[i] === 'apply'),
    },
  },
});
/** Whether the applying node applies or declines each item of its list, by the names declined for it at its gate. */
export type ChangesChosen = Implementation<typeof changesChosenSpec>;

const declineRefusedSpec = spec<(items: readonly ChangeDecline[], declines: readonly ChangeDecline[]) => ChangeDecline | null>({
  ensures: {
    declinesOfListedItemsAreTaken: {
      description: 'An approval whose every decline names an item listed behind the gate is taken, and declining all of them is taken too',
      condition: ({ input: [items, declines], output }) => (output === null) === declines.every((d) => namesAnItem(d, items)),
    },
    theRefusalNamesAnUnlistedDecline: {
      description: 'A refused approval names one of its own declines, and that one names no item listed behind the gate',
      condition: ({ input: [items, declines], output }) =>
        output === null ||
        declines.some((d) => d.node === output.node && d.name === output.name && !namesAnItem(d, items)),
    },
  },
});
/** The first decline of an approval that names no item of the lists behind its gate, or null where every one names one. */
export type DeclineRefused = Implementation<typeof declineRefusedSpec>;
