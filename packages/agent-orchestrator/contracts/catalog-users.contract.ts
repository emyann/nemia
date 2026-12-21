/**
 * Which factories use one item of a catalog of Nemia packages (agent-orchestrator, src/skills/catalog/users.ts, `catalogUsersOf`): what a
 * Catalog's item says under `factories`, so the board shows how many factories use a template, an add-on or a block.
 *
 * A factory uses an item it took itself: its template or one of its add-ons is pinned to the item's folder in the catalog's repository
 * (`PackageFrom.path`), a block taken alone included, whatever name a workflow block took in the factory. It uses a block too where it
 * took any package from that repository and its tree holds the block, of that kind and name: an agent a workflow hires, or a skill an
 * add-on lists, came with what the factory took and was never added by itself. A plugin, and any item with no folder, is used by none.
 * The repository is matched before this is asked (`sameRepository`): each factory is handed only the pins of that repository.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CatalogItemKind } from 'objects';

/** A block's kind, as a catalog of packages lists one beside its templates and add-ons. */
export type UsedBlockKind = 'workflow' | 'agent' | 'skill';

/** The item asked of: its kind, its name and its folder in the repository, null for a plugin. */
export type UsedItem = { readonly kind: CatalogItemKind; readonly name: string; readonly path: string | null };

/**
 * One factory as the count reads it: its name; the folder of each package it pins from the catalog's repository (its template's and each
 * add-on's `from.path`), none where it took nothing from there; and each block its tree holds, by kind and folder name.
 */
export type FactoryUses = {
  readonly name: string;
  readonly pinned: readonly string[];
  readonly holds: readonly { readonly kind: UsedBlockKind; readonly name: string }[];
};

/** Whether `kind` is a block's. */
const isBlock = (kind: CatalogItemKind) => kind === 'workflow' || kind === 'agent' || kind === 'skill';

/** Whether `f` took the item itself: a package it pins is at the item's folder. */
const tookIt = (item: UsedItem, f: FactoryUses) => item.path !== null && f.pinned.includes(item.path);

/** Whether `f` holds the block `item` names, brought by a package it took from the same repository. */
const broughtIt = (item: UsedItem, f: FactoryUses) =>
  item.path !== null && isBlock(item.kind) && f.pinned.length > 0 && f.holds.some((h) => h.kind === item.kind && h.name === item.name);

const catalogUsersSpec = spec<(item: UsedItem, factories: readonly FactoryUses[]) => readonly string[]>({
  requires: ({ input: [, factories] }) => factories.every((f, i) => !factories.slice(0, i).some((g) => g.name === f.name)),
  ensures: {
    takenItselfIsUsed: {
      description: 'A factory whose template or add-on is pinned to the item, a block taken alone among them, uses it',
      condition: ({ input: [item, factories], output }) =>
        factories.every((f) => !tookIt(item, f) || output.includes(f.name)),
    },
    broughtBlockIsUsed: {
      description:
        "A factory that took a package from the catalog's repository and whose tree holds the block uses it, though it never added it alone",
      condition: ({ input: [item, factories], output }) =>
        factories.every((f) => !broughtIt(item, f) || output.includes(f.name)),
    },
    noOtherUser: {
      description: 'No other factory is said to use it: one that took nothing from the repository uses none of its items',
      condition: ({ input: [item, factories], output }) =>
        output.every((name) => factories.some((f) => f.name === name && (tookIt(item, f) || broughtIt(item, f)))),
    },
    pluginUsedByNone: {
      description: 'An item with no folder, a plugin, is used by no factory',
      condition: ({ input: [item], output }) => item.path !== null || output.length === 0,
    },
    eachOnceInOrder: {
      description: 'Each factory is named once, in the order of the names',
      condition: ({ output }) => {
        const sorted = output.slice().sort();
        return output.every((name, i) => name === sorted.at(i) && !output.slice(0, i).includes(name));
      },
    },
  },
});

/** `catalogUsersOf`'s type, which the code takes: it then imports nothing of tsverify. */
export type CatalogUsersOf = Implementation<typeof catalogUsersSpec>;
