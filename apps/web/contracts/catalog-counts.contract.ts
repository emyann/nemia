/**
 * What a catalog's card on the Library's Catalogs tab says it holds (apps/web, `lib/catalogCounts.ts`, `catalogCounts`, read by
 * `components/library/CatalogsPage.tsx`): how many of each kind of item the catalog listed when it was last read, one row a kind it
 * holds, in the order a person reads them (plugins, templates, add-ons, workflows, agents, skills), and no row for a kind it holds
 * none of. The caller hands the kinds of `status.items` and words each row ("2 add-ons", "1 agent").
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CatalogItemKind } from 'objects';

/** One row of the card's counts: a kind of item, and how many of it the catalog holds. */
export type KindCount = { readonly kind: CatalogItemKind; readonly count: number };

/** Where each kind stands on the card: the order `CATALOG_ITEM_KINDS` names them in. */
const RANK = { plugin: 0, template: 1, 'add-on': 2, workflow: 3, agent: 4, skill: 5 } as const satisfies Record<CatalogItemKind, number>;

/** How many of `kinds` are `kind`. */
const held = (kinds: readonly CatalogItemKind[], kind: CatalogItemKind) => kinds.filter((one) => one === kind).length;

const catalogCountsSpec = spec<(kinds: readonly CatalogItemKind[]) => readonly KindCount[]>({
  ensures: {
    everyKindHeld: {
      description: 'Every kind the catalog holds has its row',
      condition: ({ input: [kinds], output }) => kinds.every((kind) => output.some((row) => row.kind === kind)),
    },
    noEmptyRow: {
      description: 'A kind the catalog holds none of has no row',
      condition: ({ output }) => output.every((row) => row.count > 0),
    },
    inReadingOrder: {
      description: 'The rows stand in the order a person reads the kinds, each kind once',
      condition: ({ output }) => output.every((row, at) => output.slice(0, at).every((before) => RANK[before.kind] < RANK[row.kind])),
    },
  },
});
/**
 * The law of `catalogCounts` that the verifier leaves bounded (it runs out of work counting past arrays of four): no counterexample was
 * found, and no function takes an `Implementation` of it. `test/catalog-counts.test.ts` holds it on the real function over every
 * arrangement of the kinds up to five items.
 */
export const catalogCountsTestedSpec = spec<(kinds: readonly CatalogItemKind[]) => readonly KindCount[]>({
  ensures: {
    countIsExact: {
      description: 'Each row counts exactly the items of its kind',
      condition: ({ input: [kinds], output }) => output.every((row) => row.count === held(kinds, row.kind)),
    },
  },
});

/** `catalogCounts`'s type, which src/lib/catalogCounts.ts takes: its proved laws are `catalogCountsSpec`'s, the rest the tested spec's. */
export type CatalogCounts = Implementation<typeof catalogCountsSpec>;
