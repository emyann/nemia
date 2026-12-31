/**
 * The closed words of a skill catalog, as `words.ts` holds every other: whose it is trusted as, the shape of its repository and what its
 * items are. Plain tuples of strings, importing nothing, each with its union beside it.
 */

/**
 * How far the person trusts a catalog, their word and nothing a check made: `official` (the vendor's own), `trusted` (read and
 * relied on) or `unreviewed` (a repository nobody has looked at, the one every catalog starts as). It is shown on the catalog and on each
 * skill installed from it. A skill's or a server's install is the same whatever it says; a factory's upgrade or first make that takes
 * code to run from a catalog nobody vouched for (`unreviewed`, or a catalog since removed) is filed by a person alone.
 */
export const CATALOG_TRUSTS = ['official', 'trusted', 'unreviewed'] as const;

/** One of `CATALOG_TRUSTS`. */
export type CatalogTrust = (typeof CATALOG_TRUSTS)[number];

/**
 * The shape a catalog's repository has: a Claude Code plugin marketplace (`marketplace`, `.claude-plugin/marketplace.json` listing
 * plugins), a repository of Nemia packages (`packages`, folders of `nemia.yaml`, with the blocks kept beside an `add-ons/` folder), or
 * a plain skill repository (`skills`, folders of SKILL.md).
 */
export const CATALOG_SHAPES = ['marketplace', 'packages', 'skills'] as const;

/** One of `CATALOG_SHAPES`. */
export type CatalogShape = (typeof CATALOG_SHAPES)[number];

/** Each shape of a catalog as a person reads it, the CLI's line and the board's alike. */
export const CATALOG_SHAPE_WORDS = {
  marketplace: 'plugin marketplace',
  packages: 'package repository',
  skills: 'skill repository',
} as const satisfies Record<CatalogShape, string>;

/**
 * What a catalog's item is: a plugin of a marketplace; a template or an add-on of a repository of packages, or one of the building blocks
 * kept beside its `add-ons/` folder (a workflow, an agent, a skill); or a skill of a skill repository.
 */
export const CATALOG_ITEM_KINDS = ['plugin', 'template', 'add-on', 'workflow', 'agent', 'skill'] as const;

/** One of `CATALOG_ITEM_KINDS`. */
export type CatalogItemKind = (typeof CATALOG_ITEM_KINDS)[number];
