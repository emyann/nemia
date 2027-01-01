/**
 * What a refusal of a view says of a list that may be long (`fewOf`, src/view/few.ts): the first few names, and how many more there are. A
 * view of a megabyte may name thousands of keys its list does not declare, of thousands it does, so a refusal that wrote each out would be
 * longer than the view by as many times as it has nodes. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The most names of a list a refusal says. */
const FEW = 5;

/** The names of a list a refusal says, in the list's order, and how many it leaves unsaid. */
export type Few = { readonly said: readonly string[]; readonly more: number };

const fewOfSpec = spec<(names: readonly string[]) => Few>({
  ensures: {
    fewSaid: {
      description: 'No more than five names are said, however many there are',
      condition: ({ output }) => output.said.length <= FEW,
    },
    restCounted: {
      description: 'The names said and the count of the others make the whole list',
      condition: ({ input: [names], output }) => output.said.length + output.more === names.length,
    },
    shortSaidWhole: {
      description: 'A list of five names or fewer is said whole, with none left to count',
      condition: ({ input: [names], output }) => names.length > FEW || output.more === 0,
    },
    asManyAsFit: {
      description: 'A longer list says five of its names, not fewer',
      condition: ({ input: [names], output }) => names.length <= FEW || output.said.length === FEW,
    },
    firstInOrder: {
      description: "The names said are the list's first, in its order",
      condition: ({ input: [names], output }) => output.said.every((name, at) => name === names[at]),
    },
  },
});

export type FewOf = Implementation<typeof fewOfSpec>;
