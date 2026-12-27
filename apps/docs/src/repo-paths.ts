/**
 * A path of the repository on a page is a link to that file on main, at build. `remarkRepoPaths` runs last of the site's plugins, so it
 * reads what the glossary, the catalog and a generated document put on a page too. A backticked path from `apps/`, `packages/`, `docs/`
 * or `tools/` is linked where it stands in the checkout; any other name is left as text, since `CLAUDE.md` or `.claude/` on a page is as
 * often the reader's own repository's: a page that means Nemia's writes the link by hand. A path that names nothing, in backticks or in a
 * link written by hand, fails the page's build, naming the page and the path.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { InlineCode, Link, Parent, Root } from 'mdast';
import type { RepoPathOf, Stands } from '../contracts/repo-path.contract.ts';
import { REPOSITORY } from './landing/copy.ts';

/** A path as a page cites it: segments of a file's or a folder's name, a `:line` after it at most. */
export const CITED_PATH = /^[\w.@$-]+(?:\/[\w.@*$-]+)*\/?(?::\d+)?$/;

/**
 * What a backticked span is: text to leave, a path of the repository that names nothing, or a link to what stands there.
 * @param cited The span's path, whether it is written as one, and what the checkout holds there.
 */
export const repoPathOf: RepoPathOf = (cited) => {
  const { path: at, shaped, stands } = cited;
  const ours = at.startsWith('apps/') || at.startsWith('packages/') || at.startsWith('docs/') || at.startsWith('tools/');
  if (!shaped || !ours) return { is: 'text' };
  if (stands === 'nothing') return { is: 'missing' };
  return { is: 'link', view: stands === 'file' ? 'blob' : 'tree' };
};

/** What the checkout at `root` holds at `file`, a path from it. */
const standsAt = (root: string, file: string) => {
  const found = fs.statSync(path.join(root, file), { throwIfNoEntry: false });
  if (!found) return 'nothing' satisfies Stands;
  return (found.isDirectory() ? 'folder' : 'file') satisfies Stands;
};

/** The path from the root a link written by hand to the repository's main names, its anchor left out; undefined for any other address. */
const pathOnMain = (url: string) => {
  const opening = ['blob', 'tree'].map((view) => `${REPOSITORY}/${view}/main/`).find((each) => url.startsWith(each));
  return opening === undefined ? undefined : url.slice(opening.length).split('#')[0];
};

/**
 * The remark plugin that links each path of the repository a page cites to it on main. Throws one error naming the page and every path
 * that names nothing.
 * @param options The repository's root, where a path is read from.
 */
export const remarkRepoPaths = (options: { root: string }) => (tree: Root, file: { path?: string }) => {
  const { root } = options;
  const missing: string[] = [];
  const linked = (code: InlineCode) => {
    const cited = code.value.replace(/:\d+$/, '');
    const found = repoPathOf({ path: cited, shaped: CITED_PATH.test(code.value), stands: standsAt(root, cited) });
    if (found.is === 'missing') missing.push(cited);
    if (found.is !== 'link') return code;
    return { type: 'link', url: `${REPOSITORY}/${found.view}/main/${cited}`, children: [code] } satisfies Link;
  };
  const visit = (node: Parent) => {
    node.children.forEach((child, i) => {
      if (child.type === 'inlineCode') node.children[i] = linked(child);
      else if (child.type === 'link' || child.type === 'definition') {
        const named = pathOnMain(child.url);
        if (named !== undefined && standsAt(root, named) === 'nothing') missing.push(named);
      } else if ('children' in child && child.type !== 'linkReference') visit(child);
    });
  };
  visit(tree);
  const page = path.relative(root, file.path ?? 'a page');
  if (missing.length > 0)
    throw new Error(
      `${page}: the repository holds nothing at ${missing.join(', ')}: name each file where it is now, by its path from the root`,
      { cause: { page, missing } },
    );
};
