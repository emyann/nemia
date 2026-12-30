/**
 * The templates the catalogs list, as the New factory form offers them beside those Nemia builds in (`catalogTemplates`), and the name the
 * api reads one and makes a factory from it by (`templateSource`, taken apart by `sourceParts`). Pure.
 */
import type { Catalog, CatalogTrust } from 'objects';

/** A template a catalog lists: the name the api makes a factory by, its own name, its catalog and trust label, and what it is for. */
export type CatalogTemplate = {
  readonly source: string;
  readonly name: string;
  readonly catalog: string;
  readonly trust: CatalogTrust;
  readonly description: string | null;
};

/**
 * The name the api makes a factory from a catalog's template by, and the New factory page's address names it by.
 * @param name The template's name in its catalog.
 * @param catalog The catalog's name.
 */
export const templateSource = (name: string, catalog: string) => `${name}@${catalog}`;

/**
 * What the name `templateSource` writes says: the template's own name, and its catalog's; no catalog for a template Nemia ships.
 * @param source The template's name, a catalog's as `<name>@<catalog>`.
 */
export const sourceParts = (source: string) => {
  const at = source.indexOf('@');
  return at === -1 ? { name: source, catalog: undefined } : { name: source.slice(0, at), catalog: source.slice(at + 1) };
};

/**
 * Every template of every catalog of packages, in the api's order, whatever its catalog's trust label.
 * @param catalogs The catalogs, as the api serves them.
 */
export const catalogTemplates = (catalogs: readonly Catalog[]) =>
  catalogs
    .filter(({ status }) => status.shape === 'packages')
    .flatMap(({ metadata: { name: catalog }, spec: { trust }, status }) =>
      status.items
        .filter((item) => item.kind === 'template')
        .map(
          ({ name, description }) =>
            ({ source: templateSource(name, catalog), name, catalog, trust, description }) satisfies CatalogTemplate,
        ),
    );
