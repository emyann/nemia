/**
 * The catalogs the Library reads (`GET /api/catalogs`, `GET /api/catalogs/{name}`) and the two writes the board makes: a catalog added
 * from its source (`POST /api/catalogs`) and its trust label set (`PUT /api/catalogs/{name}`, read then written at its resourceVersion).
 * Update and remove stay at the command line. Read on each visit and after a write, never polled: a catalog is read from its repository
 * when it is added or updated, not when the board asks.
 */
import { queryOptions } from '@tanstack/react-query';
import type { CatalogAdd, CatalogTrust } from 'objects';
import { catalogs } from './objects.ts';

/** The key every read of a catalog is under, which a write invalidates. */
export const CATALOGS_KEY = ['catalogs'] as const;

/** Every catalog, as the api serves them. */
export const catalogsQuery = queryOptions({
  retry: false,
  queryKey: CATALOGS_KEY,
  queryFn: async () => (await catalogs.list()).items,
});

/**
 * The catalog `name`, as last read from its repository.
 * @param name The catalog's name.
 */
export const catalogQuery = (name: string) =>
  queryOptions({ retry: false, queryKey: [...CATALOGS_KEY, name], queryFn: () => catalogs.get(name) });

/**
 * Adds a catalog from its source; rejects with the api's refusal in full: a repository of neither shape (422), one already held (409), or
 * a caller that is no person (403).
 * @param payload The source, and the trust label where the person chose one.
 */
export const addCatalog = (payload: CatalogAdd) => catalogs.add(payload);

/**
 * Sets the trust label of the catalog `name`: reads it, then writes its spec whole with the new label at the resourceVersion read.
 * @param change The catalog's name and the label to give it.
 * @param change.name The catalog's name.
 * @param change.trust The label to give it.
 */
export const setCatalogTrust = async (change: { name: string; trust: CatalogTrust }) => {
  const read = await catalogs.get(change.name);
  return catalogs.put(change.name, {
    metadata: { name: change.name, resourceVersion: read.metadata.resourceVersion },
    spec: { ...read.spec, trust: change.trust },
  });
};
