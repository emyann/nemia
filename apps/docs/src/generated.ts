/**
 * A package's generated document on a page, included at build. A fence `generated` holds one line, the path of a markdown file of a
 * package's docs from the repository's root (`packages/<package>/docs/<name>.md`); the plugin replaces it by that file's sections,
 * without its top heading and its comments, tables included. A second line, `drawn`, draws the example of each section
 * (`src/views/examples.ts`), named by its second-level heading, under that section's first paragraph; the page imports `Drawn`. A fence of
 * another shape, a path outside a package's docs and a file that is not there fail the page's build, naming the page and the fix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import type { Root, RootContent } from 'mdast';

/** The path a fence may name: a markdown file directly under a package's docs. */
const DOC = /^packages\/[\w-]+\/docs\/[\w-]+\.md$/;

/** The drawing of the example `view`, as MDX reads `<Drawn view="…" />` on a line of its own. */
const drawingOf = (view: string) =>
  ({
    type: 'mdxJsxFlowElement',
    name: 'Drawn',
    attributes: [{ type: 'mdxJsxAttribute', name: 'view', value: view }],
    children: [],
  }) as unknown as RootContent;

/** `nodes` with the drawing of each section under its first paragraph, the section named by its second-level heading. */
const withDrawings = (nodes: readonly RootContent[]) => {
  let section: string | undefined;
  return nodes.flatMap((node) => {
    if (node.type === 'heading' && node.depth === 2) section = node.children.map((word) => ('value' in word ? word.value : '')).join('');
    if (node.type !== 'paragraph' || section === undefined) return [node];
    const drawing = drawingOf(section);
    section = undefined;
    return [node, drawing];
  });
};

/**
 * Replaces each `generated` fence by the document it names, read under `root`.
 * @param options The repository's root, where the document's path is read from.
 */
export const remarkGenerated = (options: { root: string }) => (tree: Root, file: { path?: string }) => {
  const { root } = options;
  const page = path.relative(root, file.path ?? 'a page');
  tree.children = tree.children.flatMap((node) => {
    if (node.type !== 'code' || node.lang !== 'generated') return [node];
    const [named = '', drawn, ...rest] = node.value.trim().split('\n');
    if (!DOC.test(named) || (drawn !== undefined && drawn !== 'drawn') || rest.length > 0)
      throw new Error(
        `${page}: a generated fence holds the path of a package's document (packages/<package>/docs/<name>.md), and \`drawn\` on a second line to draw each part; write those`,
      );
    const source = path.join(root, named);
    if (!fs.existsSync(source)) throw new Error(`${page}: ${named} is not there: write the document, or name the right path in the fence`);
    const parsed = fromMarkdown(fs.readFileSync(source, 'utf8'), { extensions: [gfmTable()], mdastExtensions: [gfmTableFromMarkdown()] });
    const kept = parsed.children.filter((child) => child.type !== 'html' && !(child.type === 'heading' && child.depth === 1));
    return drawn === undefined ? kept : withDrawings(kept);
  });
};
