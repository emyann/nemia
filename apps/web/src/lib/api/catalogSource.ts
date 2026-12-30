/**
 * What the reads of a catalog and of the templates it lists share: the key each is kept under (`CATALOGS_KEY`), and the name such a
 * template is asked by, written (`templateSource`) and taken apart (`sourceParts`). It imports nothing, so any read may import it.
 */

/** The key every read of a catalog, and of a template one lists, is under, which a write invalidates. */
export const CATALOGS_KEY = ['catalogs'] as const;

/**
 * The name the api reads a catalog's template and makes a factory from it by, and the board's addresses name it by.
 * @param name The template's name in its catalog.
 * @param catalog The catalog's name.
 */
export const templateSource = (name: string, catalog: string) => `${name}@${catalog}`;

/**
 * What the name `templateSource` writes says: the template's own name, and its catalog's; no catalog for a template Nemia builds in.
 * @param source The template's name, a catalog's as `<name>@<catalog>`.
 */
export const sourceParts = (source: string) => {
  const at = source.indexOf('@');
  return at === -1 ? { name: source, catalog: undefined } : { name: source.slice(0, at), catalog: source.slice(at + 1) };
};
