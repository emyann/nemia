/** The parts of the catalog, read from its generated document, so no list of them is typed on the site. */
import fs from 'node:fs';
import path from 'node:path';

/** The catalog's document, from the repository's root, which `closeout-views.mdx` shows and draws. */
export const CATALOG = 'packages/agent-orchestrator/docs/view-catalog.md';

/**
 * The names of the parts, in the document's order: its second-level headings.
 * @param root The repository's root.
 */
export const partsListed = (root: string) =>
  [...fs.readFileSync(path.join(root, CATALOG), 'utf8').matchAll(/^## (\S+)$/gm)].map((heading) => heading[1] ?? '');
