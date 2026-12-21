/**
 * A catalog read from its repository, judged by what is pure (`contracts/skill-catalog.contract.ts` proves `catalogOf`): which shape the
 * fetched tree has, its items and the name it is kept under; and which catalog an installed skill's repository belongs to
 * (`catalogOfInstall`). The fetch is `snapshot.store.ts`'s and the records are `catalog.store.ts`'s; the files of the fetched tree are read
 * in `catalog.verb.ts` (`catalogReadIn`), since a store file may not import `install.store.ts`'s SKILL.md folders.
 */
import { repoNameOf } from './repo-name.ts';
import type { CatalogFound, CatalogOf, CatalogRead } from '../../../contracts/skill-catalog.contract.ts';

/** The name a catalog is kept under: the one asked, else the marketplace's own, else the repository's last segment. */
const nameOf = (read: CatalogRead) => {
  if (read.asked !== null) return read.asked;
  const own = read.marketplace?.kind === 'read' ? read.marketplace.name : null;
  return own !== null && own.length > 0 ? own : repoNameOf(read.url);
};

/** The refusal of a catalog, a shape it does not have. */
const refused = (message: string) => ({ kind: 'refused', message }) satisfies CatalogFound;

/**
 * The catalog a fetched tree is: a plugin marketplace where it holds the marketplace file, else a repository of packages where it holds
 * one, else a repository of skills; refused where the file does not read, an entry lacks its name or source, or the tree has no shape.
 * @param read What the tree holds: the name asked, the repository's URL, the marketplace file as read, its packages and blocks, and each
 * skill folder.
 */
export const catalogOf: CatalogOf = (read) => {
  const found = read.marketplace;
  if (found !== null) {
    if (found.kind === 'unread')
      return refused(
        `${read.url} holds a marketplace file, but it does not read (${found.message}): fix the file in the repository, then add the catalog again.`,
      );
    const bad = found.plugins.find((plugin) => plugin.name === null || plugin.source === null);
    if (bad !== undefined)
      return refused(
        `a plugin of the marketplace in ${read.url}${bad.name === null ? '' : ` (${bad.name})`} has no ${bad.name === null ? 'name' : 'source'}, and a marketplace with such a plugin is refused: give each plugin a name and a source in its marketplace file.`,
      );
    return {
      kind: 'marketplace',
      name: nameOf(read),
      items: found.plugins.map((plugin) => ({
        name: plugin.name ?? '',
        kind: 'plugin',
        description: plugin.description,
        path: null,
        source: plugin.source,
      })),
    };
  }
  if (read.packages.length > 0)
    return {
      kind: 'packages',
      name: nameOf(read),
      items: read.packages.map((found) => ({
        name: found.name,
        kind: found.kind,
        description: found.description,
        path: found.path,
        source: null,
      })),
    };
  if (read.skills.length === 0)
    return refused(
      `${read.url} is no catalog: it holds no marketplace file, no nemia.yaml and no SKILL.md. Add a repository of one of those three shapes.`,
    );
  return {
    kind: 'skills',
    name: nameOf(read),
    items: read.skills.map((skill) => ({
      name: skill.name,
      kind: 'skill',
      description: skill.description,
      path: skill.path,
      source: null,
    })),
  };
};

/**
 * A repository's URL without a trailing `/` or `.git`, so one repository typed two ways is one.
 * @param url The repository's URL.
 */
export const sameRepository = (url: string) => {
  const slashless = url.endsWith('/') ? url.slice(0, -1) : url;
  return slashless.endsWith('.git') ? slashless.slice(0, -4) : slashless;
};

/**
 * The catalog whose repository `sourceUrl` is, or null where none holds it.
 * @param sourceUrl The repository an installed skill's pin names.
 * @param catalogs Each catalog, with the repository it was read from and its trust label.
 */
export function catalogOfInstall<Held extends { readonly url: string }>(sourceUrl: string, catalogs: readonly Held[]) {
  const wanted = sameRepository(sourceUrl);
  return catalogs.find((catalog) => sameRepository(catalog.url) === wanted) ?? null;
}
