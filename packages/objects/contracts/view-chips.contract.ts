/**
 * Where a node directly under a view's root is read, when the view is read as chips (`chipPlaceOf`, src/view-chips.ts): on a chip of its
 * own, on the first chip with the others, or on none. In the default view a list of objects and a shaped field have a chip each, and every
 * text, yes or no, number, tag, link, record and list of scalars is a section of the first. In an authored view the author's own groups are
 * the chips, and what stands beside them joins the first. What holds nothing has no chip, and nothing that holds something is without one.
 * `viewChipsOf` reads a served view into these nodes and lays the chips out; `test/view-chips.test.ts` holds that. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ViewPart, ViewSource } from '../src/words.ts';

/**
 * A node directly under the root of a served view: its part, whether it has a title once its props are read from the output, and whether
 * all it draws holds nothing.
 */
export type TopNode = { readonly part: ViewPart; readonly titled: boolean; readonly empty: boolean };

/** Where a node is read: a chip of its own, the first chip, or none. */
export type ChipPlace = 'own' | 'first' | 'none';

/** Whether a part draws a list of objects, or a field the machinery reads by its shape as a list. */
const listsObjects = (part: ViewPart) =>
  part === 'Items' ||
  part === 'Questions' ||
  part === 'Budgets' ||
  part === 'Changes' ||
  part === 'Asks' ||
  part === 'Parts';

/** Whether a node is a group its author titled. */
const isTitledGroup = (node: TopNode) => node.part === 'Group' && node.titled;

const chipPlaceOfSpec = spec<(source: ViewSource, node: TopNode) => ChipPlace>({
  ensures: {
    heldIsRead: {
      description: 'A node that holds something is on a chip, whatever its part and whoever wrote the view',
      condition: ({ input: [, node], output }) => node.empty || output !== 'none',
    },
    emptyHasNoChip: {
      description: 'A node that holds nothing is on no chip',
      condition: ({ input: [, node], output }) => !node.empty || output === 'none',
    },
    aListOfObjectsHasItsOwn: {
      description: 'In the default view, a list of objects or a shaped field that holds something has a chip of its own',
      condition: ({ input: [source, node], output }) =>
        source !== 'default' || node.empty || !listsObjects(node.part) || output === 'own',
    },
    theRestShareTheFirst: {
      description: 'In the default view, any other field that holds something is on the first chip',
      condition: ({ input: [source, node], output }) =>
        source !== 'default' || node.empty || listsObjects(node.part) || output === 'first',
    },
    aGroupHasItsOwn: {
      description: 'In an authored view, a titled group that holds something has a chip of its own',
      condition: ({ input: [source, node], output }) => source !== 'authored' || node.empty || !isTitledGroup(node) || output === 'own',
    },
    besideTheGroupsIsFirst: {
      description: 'In an authored view, anything else that holds something is on the first chip, a list of objects among it',
      condition: ({ input: [source, node], output }) => source !== 'authored' || node.empty || isTitledGroup(node) || output === 'first',
    },
  },
});

/** `chipPlaceOf`'s type, which src/view-chips.ts takes. */
export type ChipPlaceOf = Implementation<typeof chipPlaceOfSpec>;
