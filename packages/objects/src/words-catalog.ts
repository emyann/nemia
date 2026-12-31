/** The closed words of a catalog's items (`catalog.ts`), cut from `words.ts` as it is kept. */

/**
 * What a catalog's item is: a plugin of a marketplace; a template or an add-on of a repository of packages, or one of the building blocks
 * kept beside its `add-ons/` folder (a workflow, an agent, a skill); or a skill of a skill repository.
 */
export const CATALOG_ITEM_KINDS = ['plugin', 'template', 'add-on', 'workflow', 'agent', 'skill'] as const;

/** One of `CATALOG_ITEM_KINDS`. */
export type CatalogItemKind = (typeof CATALOG_ITEM_KINDS)[number];
