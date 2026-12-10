/**
 * A package's generated document on a page, included at build. A fence `generated` holds one line, the path of a markdown file of a
 * package's docs from the repository's root (`packages/<package>/docs/<name>.md`); the plugin replaces it by that file's sections,
 * without its top heading and its comments, tables included. A fence of another shape, a path outside a package's docs and a file that
 * is not there fail the page's build, naming the page and the fix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTable } from 'micromark-extension-gfm-table';
import type { Root } from 'mdast';

/** The path a fence may name: a markdown file directly under a package's docs. */
const DOC = /^packages\/[\w-]+\/docs\/[\w-]+\.md$/;

/**
 * Replaces each `generated` fence by the document it names, read under `root`.
 * @param options The repository's root, where the document's path is read from.
 */
export const remarkGenerated = (options: { root: string }) => (tree: Root, file: { path?: string }) => {
  const { root } = options;
  const page = path.relative(root, file.path ?? 'a page');
  tree.children = tree.children.flatMap((node) => {
    if (node.type !== 'code' || node.lang !== 'generated') return [node];
    const named = node.value.trim();
    if (named.includes('\n') || !DOC.test(named))
      throw new Error(
        `${page}: a generated fence holds one line, the path of a package's document (packages/<package>/docs/<name>.md); write that path`,
      );
    const source = path.join(root, named);
    if (!fs.existsSync(source)) throw new Error(`${page}: ${named} is not there: write the document, or name the right path in the fence`);
    const parsed = fromMarkdown(fs.readFileSync(source, 'utf8'), { extensions: [gfmTable()], mdastExtensions: [gfmTableFromMarkdown()] });
    return parsed.children.filter((child) => child.type !== 'html' && !(child.type === 'heading' && child.depth === 1));
  });
};
