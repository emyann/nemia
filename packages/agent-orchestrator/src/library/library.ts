/**
 * What a factory has added from the store's library, and what each add is: four pure deciders, read afresh on every call and carrying
 * nothing between passes. Their laws are `contracts/library-add.contract.ts`'s.
 *
 * `libraryAddsOf`: a factory's adds are its record's where it has one, and else those its workflows resolve from the library today.
 * `libraryAddState`: an add is resolved, shadowed by the factory's own, missing from the library, or behind it. `addedServerFrom`:
 * an added server is the factory's copy, else the library's remote one. `libraryAddRefusal`: an add of a name
 * the library does not hold, or a removal of one not added, is NotFound.
 */
import type {
  AddedServerFromOf,
  LibraryAddRefusal,
  LibraryAddStateOf,
  LibraryAddsOf,
  LibraryRef,
  Origin,
} from '../../contracts/library-add.contract.ts';

export type { LibraryKind, LibraryRef } from '../../contracts/library-add.contract.ts';

/**
 * A factory's adds: its record's, where it has one, else those its workflows resolve from the library today.
 * @param recorded The factory's record of its adds, or undefined where none was written.
 * @param derived The library items the factory's workflows resolve today.
 */
export const libraryAddsOf: LibraryAddsOf = (recorded, derived) => recorded ?? derived;

/** Whether `held` holds an origin of `of`. */
const holdsAny = (held: readonly Origin[], of: readonly Origin[]) => held.some((origin) => of.includes(origin));

/**
 * What an add is in its factory, from the origins that hold its name.
 * @param held The origins that hold the add's name where the factory looks it up.
 * @param same Whether the factory runs what the library holds now: false for a local server it has no copy of, or another one.
 */
export const libraryAddState: LibraryAddStateOf = (held, same) => {
  if (!holdsAny(held, ['user', 'builtin'])) return 'missing';
  if (holdsAny(held, ['factory', 'repo'])) return 'shadowed';
  return same ? 'resolved' : 'behind';
};

/**
 * Where an added server is read from: the factory's copy, the library's remote server, or nowhere, and nothing is handed.
 * @param copied Whether the add holds a copy of the server.
 * @param held What the library holds under its name now.
 */
export const addedServerFrom: AddedServerFromOf = (copied, held) => {
  if (copied) return 'copy';
  return held === 'remote' ? 'library' : 'none';
};

/** Nothing of that name in the library to add. */
const NOT_HELD = 'The library holds no item of that name: list it (`nemia get <kind> -A`) for the names it holds, or make it there first.';

/** Nothing of that name added to take off. */
const NOT_ADDED = 'The factory has not added that item: list its adds (`nemia get libraryadds -n <factory>`) for the names it has.';

/**
 * Why an add or a removal of an add is refused, or null where it goes on.
 * @param does Whether the write adds the item or removes the add.
 * @param held Whether the library holds the item's name.
 * @param added Whether the factory has added it.
 */
export const libraryAddRefusal: LibraryAddRefusal = (does, held, added) => {
  if (does === 'add') return held ? null : { kind: 'NotFound', message: NOT_HELD };
  return added ? null : { kind: 'NotFound', message: NOT_ADDED };
};

/**
 * The add `ref` as its object's name, `<kind>.<name>`, as a Hire is named `<workflow>.<step>`.
 * @param ref The add.
 */
export const addName = (ref: LibraryRef) => `${ref.kind}.${ref.name}`;

/**
 * Whether two adds name one item.
 * @param a An add.
 * @param b The add it is compared with.
 */
export const sameAdd = (a: LibraryRef, b: LibraryRef) => a.kind === b.kind && a.name === b.name;
