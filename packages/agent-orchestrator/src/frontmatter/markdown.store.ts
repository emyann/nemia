/**
 * The markdown files under a folder, by the one walk `nemia frontmatter rewrite` makes of a person's folders (`frontmatter.verb.ts`) and
 * the store's files layer of the inbox (`store-files/run-files.store.ts`). A bottom store: it imports no store file.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The folders a walk does not go into: a repository's history and a package's dependencies. */
const SKIPPED = new Set(['.git', 'node_modules']);

/**
 * Every `*.md` file under `dir`, in order, `.git`, `node_modules` and links passed over.
 * @param dir The folder to walk.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
export function markdownIn(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((d) => {
      const at = path.join(dir, d.name);
      if (d.isDirectory()) return SKIPPED.has(d.name) ? [] : markdownIn(at);
      return d.isFile() && d.name.endsWith('.md') ? [at] : [];
    });
}
