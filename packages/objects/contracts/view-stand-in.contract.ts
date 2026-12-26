/**
 * What stands in for a node of a written view whose part this Nemia's catalog does not name (`standInOf`, src/view-known.ts), as a view
 * frozen by another version may hold. An author is refused such a part when the view is written (`viewRefusals`); a view already frozen
 * still draws, as if its author had placed the node's field by name. `knownViewOf` reads each node into this and writes the view back;
 * `test/view-known.test.ts` holds that. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A node of a written view: whether the catalog names its part, whether its key draws a field (`field:<name>`), whether it holds other
 * nodes, and whether a prop of it is bound to a field that the view draws nowhere else.
 */
export type WrittenPart = {
  readonly known: boolean;
  readonly drawsField: boolean;
  readonly holds: boolean;
  readonly bindsUndrawn: boolean;
};

/**
 * What is drawn in a node's place: the node itself, Nemia's own node for the field its key draws (`field`), a plain column of the nodes it
 * holds, under any field it binds that the view draws nowhere else (`column`), Nemia's own node for the field it binds (`bound`), or
 * nothing.
 */
export type StandIn = 'itself' | 'field' | 'column' | 'bound' | 'nothing';

const standInOfSpec = spec<(node: WrittenPart) => StandIn>({
  ensures: {
    aKnownPartIsKept: {
      description: 'A node of a part the catalog names is drawn as it was written, and one of any other part never is',
      condition: ({ input: [node], output }) => node.known === (output === 'itself'),
    },
    aFieldIsStillDrawn: {
      description: "A field's node of a part the catalog lacks is drawn as the default view draws the field",
      condition: ({ input: [node], output }) => node.known || !node.drawsField || output === 'field',
    },
    whatItHeldIsKept: {
      description: 'A node that held others, of a part the catalog lacks, is a column of them, so none is lost with it',
      condition: ({ input: [node], output }) => node.known || node.drawsField || !node.holds || output === 'column',
    },
    whatItReadIsDrawn: {
      description:
        'A node that read a field the view draws nowhere else, of a part the catalog lacks, is that field as the default draws it',
      condition: ({ input: [node], output }) => node.known || node.drawsField || node.holds || !node.bindsUndrawn || output === 'bound',
    },
    onlyWhatShowsNothingGoes: {
      description: 'Only a node of a part the catalog lacks that draws, holds and reads nothing of its own is left out',
      condition: ({ input: [node], output }) => node.known || node.drawsField || node.holds || node.bindsUndrawn || output === 'nothing',
    },
  },
});

/** `standInOf`'s type, which src/view-known.ts takes. */
export type StandInOf = Implementation<typeof standInOfSpec>;
