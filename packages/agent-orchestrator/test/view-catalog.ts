/**
 * The closeout view's catalog, described: the parts a view may name, what each is for and the props it takes, read from the catalog
 * itself (`catalogRead`) and written as `docs/view-catalog.md`. Run from the repository's root,
 * `node packages/agent-orchestrator/test/view-catalog.ts`
 * writes it; `test/view-catalog.test.ts` refuses a committed copy that differs. Tooling, not product code: nothing in `src` reads it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { catalogRead } from '../src/view/index.ts';

/** The file the document is written to, by absolute path. */
export const CATALOG_DOC = path.join(import.meta.dirname, '..', 'docs', 'view-catalog.md');

/** The command that writes the document, typed from the repository's root. */
export const CATALOG_COMMAND = 'node packages/agent-orchestrator/test/view-catalog.ts';

/** The document's path from the repository's root, as a refusal names it. */
const DOC_FROM_ROOT = 'packages/agent-orchestrator/docs/view-catalog.md';

/** A JSON Schema's type as a word a person reads: its `type`, or the kinds of its `anyOf`, joined by "or". */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const kindOf = (schema: unknown): string => {
  if (typeof schema !== 'object' || schema === null) return 'any';
  const s = schema as { type?: unknown; anyOf?: unknown[]; items?: unknown };
  if (Array.isArray(s.anyOf)) return s.anyOf.map(kindOf).join(' or ');
  if (s.type === 'array') return `list of ${kindOf(s.items)}`;
  if (typeof s.type === 'string') return s.type === 'object' ? 'object' : s.type;
  return 'any';
};

/** The document the catalog gives. */
export const catalogDocument = () => {
  const sections = catalogRead().map(({ part, said, written, holds, props }) => {
    const rows = Object.entries(props.properties ?? {}).map(
      ([name, schema]) => `| \`${name}\` | ${kindOf(schema)} | ${props.required?.includes(name) ? 'yes' : 'no'} |`,
    );
    return [
      `## ${part}`,
      `${said} ${holds ? 'It holds other nodes, as its children.' : 'It holds no other node.'}${written ? '' : ' Nemia alone draws it: place its field by name, `field:<name>`, and write no node of it.'}`,
      rows.length ? ['| Prop | Takes | Required |', '| --- | --- | --- |', ...rows].join('\n') : 'It takes no props.',
    ].join('\n\n');
  });
  return (
    [
      "# A closeout view's parts",
      `<!-- Generated from the catalog by \`${CATALOG_COMMAND}\`. Do not edit by hand: change the catalog, then run the command. -->`,
      'These are the parts a view is drawn with. A prop may be written as a value, or bound to a field of the output with `{ "$state": "/output/<field>" }`.',
      ...sections,
    ].join('\n\n') + '\n'
  );
};

/**
 * The faults of a committed document against the one the catalog gives: none when they are equal, otherwise one naming the document
 * and the command that writes it.
 * @param committed The text of the committed document.
 * @param generated The text the catalog gives.
 */
export const staleness = (committed: string, generated: string) =>
  committed === generated
    ? []
    : [
        `${DOC_FROM_ROOT} is not what the catalog gives: write it again with \`${CATALOG_COMMAND}\` from the repository's root, and commit it`,
      ];

if (import.meta.main) {
  fs.mkdirSync(path.dirname(CATALOG_DOC), { recursive: true });
  fs.writeFileSync(CATALOG_DOC, catalogDocument());
  console.log(`wrote ${DOC_FROM_ROOT}`);
}
