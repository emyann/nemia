/**
 * The catalogs the Library reads (`GET /api/catalogs`, `GET /api/catalogs/{name}`) and the four writes the board makes: a catalog added
 * from its source (`POST /api/catalogs`), its trust label set (`PUT /api/catalogs/{name}`, read then written at its resourceVersion), its
 * repository read again (`POST /api/catalogs/{name}/update`) and the catalog removed (`DELETE /api/catalogs/{name}`). Read
 * on each visit and after a write, never polled: a catalog is read from its repository when it is added or updated, not when the board
 * asks.
 */
import { queryOptions } from '@tanstack/react-query';
import { Effect } from 'effect';
import { Catalog, type CatalogAdd, CatalogList, type CatalogTrust, type CatalogWrite } from 'objects';
import { call, listed, read, write } from './objects.ts';
import { everyPage } from './read.ts';

/** How a write of a catalog is read and refused: what it may have done, and what to look at before writing again. */
const catalogWritten = write(Catalog, 'The catalog may be changed: read the catalogs again before writing one again.');

/** The catalogs Nemia reads for items, added and labelled by a caller whose roles grant it. */
const catalogs = {
  /** Every Catalog, every page. */
  list: () => everyPage((asked) => call((c) => c.catalogs.listAll({ query: asked }).pipe(Effect.flatMap(listed)), read(CatalogList))),
  /** The Catalog `name`, as last read from its repository. */
  get: (name: string) => call((c) => c.catalogs.get({ params: { name } }), read(Catalog)),
  /** A catalog added from `payload`'s source: answers it as read. */
  add: (payload: CatalogAdd) => call((c) => c.catalogs.add({ payload }), catalogWritten),
  /** The Catalog `name` written whole as `payload`, at the resourceVersion it carries: answers it as it then reads. */
  put: (name: string, payload: CatalogWrite) => call((c) => c.catalogs.put({ params: { name }, query: {}, payload }), catalogWritten),
  /** The Catalog `name` read again from its repository, at the tip of its ref: answers it as it then reads. */
  update: (name: string) => call((c) => c.catalogs.update({ params: { name } }), catalogWritten),
  /** The Catalog `name` removed, what was installed from it kept: answers it as it was. */
  remove: (name: string) => call((c) => c.catalogs.delete({ params: { name } }), catalogWritten),
};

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
 * Reads the repository of the catalog `name` again, keeping its trust label; rejects with the api's refusal in full.
 * @param name The catalog's name.
 */
export const updateCatalog = (name: string) => catalogs.update(name);

/**
 * Removes the catalog `name`; what was installed from it stays. Rejects with the api's refusal in full.
 * @param name The catalog's name.
 */
export const removeCatalog = (name: string) => catalogs.remove(name);

/**
 * Sets the trust label of the catalog `name`: reads it, then writes its spec whole with the new label at the resourceVersion read.
 * @param change The catalog's name and the label to give it.
 * @param change.name The catalog's name.
 * @param change.trust The label to give it.
 */
export const setCatalogTrust = async (change: { name: string; trust: CatalogTrust }) => {
  const held = await catalogs.get(change.name);
  return catalogs.put(change.name, {
    metadata: { name: change.name, resourceVersion: held.metadata.resourceVersion },
    spec: { ...held.spec, trust: change.trust },
  });
};
