/**
 * A file of the repository shown as code on a page, read at build. A fence `snippet` holds the file's path from the repository's root, and
 * on a second line, where the page shows its front matter alone, the word `frontmatter`. The plugin replaces it by an ordinary block of
 * code: the file's text, titled by its path, which Starlight draws as any other. A path outside the folders below, a file that is not
 * there, another second line and a file with no front matter to show each fail the page's build, naming the page and the fix.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fromMarkdown } from 'mdast-util-from-markdown';
import type { Code, Nodes, Root } from 'mdast';

/**
 * The files a fence may name: what a template, an add-on, a workflow or a skill Nemia ships, or an example is written in, and the SDK's
 * example programs.
 */
const SHOWN =
  /^packages\/(?:(?:templates|agent-orchestrator\/(?:workflows|skills|wf-examples))\/[\w./-]+\.(?=(?:md|yaml|json)$)|sdk\/examples\/[\w-]+\.(?=ts$))(\w+)$/;

/** The block a markdown file opens on, its two `---` lines included. */
const FRONTMATTER = /^---\n[\s\S]*?\n---(?=\n|$)/;

/** The lines of a fence: the path it names, then what of the file it shows. */
const linesOf = (fence: Code) => fence.value.trim().split('\n');

/** The `snippet` fences under `node`, in the page's order. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const fencesIn = (node: Nodes): Code[] => {
  if (node.type === 'code') return node.lang === 'snippet' ? [node] : [];
  return 'children' in node ? node.children.flatMap(fencesIn) : [];
};

/**
 * The paths a page's `snippet` fences name, as they are written.
 * @param markdown The page's text.
 */
export const snippetsIn = (markdown: string) => fencesIn(fromMarkdown(markdown)).map((fence) => linesOf(fence)[0] ?? '');

/**
 * Turns each `snippet` fence into a block of code holding the file it names, read under `root`.
 * @param options The repository's root, where the file's path is read from.
 */
export const remarkSnippet = (options: { root: string }) => (tree: Root, file: { path?: string }) => {
  const { root } = options;
  const page = path.relative(root, file.path ?? 'a page');
  for (const fence of fencesIn(tree)) {
    const [named = '', part, ...more] = linesOf(fence);
    const lang = SHOWN.exec(named)?.[1];
    if (lang === undefined || path.posix.normalize(named) !== named)
      throw new Error(
        `${page}: a snippet fence cannot show "${named}": name a .md, .yaml or .json file under packages/templates/, packages/agent-orchestrator/workflows/, packages/agent-orchestrator/skills/, packages/agent-orchestrator/wf-examples/, or a .ts file of packages/sdk/examples/, by its path from the root`,
        { cause: { page, named, refused: 'folder' } },
      );
    if (more.length > 0 || (part !== undefined && part !== 'frontmatter'))
      throw new Error(`${page}: the snippet fence of ${named} holds a path, then the word frontmatter or nothing: take the rest out`, {
        cause: { page, named, refused: 'lines' },
      });
    const source = path.join(root, named);
    if (!fs.existsSync(source))
      throw new Error(`${page}: ${named} is not there: name the file where it is now in the snippet fence`, {
        cause: { page, named, refused: 'missing' },
      });
    const text = fs.readFileSync(source, 'utf8').trimEnd();
    const shown = part === undefined ? text : FRONTMATTER.exec(text)?.[0];
    if (shown === undefined)
      throw new Error(`${page}: ${named} has no front matter: take the word frontmatter out of its snippet fence`, {
        cause: { page, named, refused: 'frontmatter' },
      });
    fence.lang = lang;
    fence.meta = `title="${named}"`;
    fence.value = shown;
  }
};
