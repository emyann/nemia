/**
 * The templates the catalogs list, as the New factory form offers them beside those Nemia builds in (`catalogTemplates`), each by the name
 * the api makes a factory from it by. Pure.
 */
import type { Catalog, CatalogTrust } from 'objects';
import { templateSource } from './api/catalogSource.ts';

/** A template a catalog lists: the name the api makes a factory by, its own name, its catalog and trust label, and what it is for. */
export type CatalogTemplate = {
  readonly source: string;
  readonly name: string;
  readonly catalog: string;
  readonly trust: CatalogTrust;
  readonly description: string | null;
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
