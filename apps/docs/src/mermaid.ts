/**
 * Mermaid on the docs' pages, drawn at build by Pele into an SVG that takes the site's colours and faces (`--pele-*`,
 * `src/styles/board.css`). A fence `mermaid diagram=<name>` holds nothing: its diagram is the code's own, a state machine or a layer's
 * model as an entity-relation diagram, read from between its `diagram:<name>` markers in the packages' docs, never copied. Any other
 * `mermaid` fence is a flowchart or a sequence drawn on the page. A diagram Pele cannot read fails the page's build, naming its line.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Code, Html, Parent, Root } from 'mdast';
import { render, type RenderOptions } from 'pele';

/** The headers a diagram drawn on a page opens with: a flowchart or a sequence. A state diagram is its machine's, never drawn by hand. */
const DRAWN = /^(?:(?:graph|flowchart)\s+(?:TD|TB|LR|BT|RL)|sequenceDiagram)$/;

/** The widest a page's column is, in pixels: the site's `--sl-content-width`, 48rem, less a frame's padding. */
const COLUMN = 720;

/** How a diagram is laid out: within the column, a sequence's messages wrapped and its actors named once, at its head. */
const LAYOUT: RenderOptions = { maxWidth: COLUMN, config: { sequence: { wrap: true, mirrorActors: false } } };

/** How much wider than the column a diagram is when its words are too small to read once it is drawn whole: it takes the zoom then. */
const ZOOMED = 1.25;

/** One transition of a state diagram: its two states, and its label where it has one. */
const TRANSITION = /^\s*(\S+) --> (\S+?)(?:: (.+))?$/;

/**
 * A state diagram with one arrow from a state to another, its transitions' labels one under the other, where a machine prints an arrow
 * each: a machine of sixty transitions is read, not followed. Any other diagram is as written.
 * @param source The diagram's Mermaid text.
 */
export const bundled = (source: string) => {
  if (!source.trimStart().startsWith('stateDiagram')) return source;
  const labels = new Map<string, string[]>();
  const lines = source.split('\n').flatMap((line) => {
    const move = TRANSITION.exec(line);
    if (!move) return [line];
    const arrow = `  ${move[1]} --> ${move[2]}`;
    const known = labels.get(arrow);
    const label = move[3] === undefined ? [] : [move[3]];
    if (known) known.push(...label);
    else labels.set(arrow, label);
    return known ? [] : [arrow];
  });
  return lines.map((line) => (labels.get(line)?.length ? `${line}: ${labels.get(line)?.join('<br/>')}` : line)).join('\n');
};

/** A diagram drawn in a figure: the frame, and in it the drawing, which a page zooms (`src/zoom.ts`) where it is far wider than it. */
const figureOf = (source: string, idPrefix: string) => {
  const { svg, width } = render(bundled(source), { ...LAYOUT, idPrefix });
  const zoom = width > COLUMN * ZOOMED ? ' data-zoom' : '';
  return `<figure class="diagram not-content"><div class="drawing"${zoom}>${svg}</div></figure>`;
};

/** The `diagram=<name>` a fence's meta names, or undefined for a fence drawn on its page. */
const NAMED = /(?:^|\s)diagram=([a-z][\w-]*)(?=\s|$)/;

/**
 * The Mermaid block between `diagram:<name>:begin` and `diagram:<name>:end` in a markdown text, or undefined where it holds none.
 * @param markdown The text of a markdown doc to look in.
 * @param name The diagram's name, as its markers spell it.
 */
export const diagramIn = (markdown: string, name: string) => {
  const lines = markdown.split('\n');
  const begin = lines.findIndex((l) => l.startsWith(`<!-- diagram:${name}:begin`));
  const end = lines.findIndex((l, i) => i > begin && l === `<!-- diagram:${name}:end -->`);
  if (begin < 0 || end < 0) return undefined;
  const block = lines.slice(begin + 1, end);
  return block[0] === '```mermaid' && block.at(-1) === '```' ? block.slice(1, -1).join('\n') : undefined;
};

/** The package docs a marker may sit in: each package's `README.md` and the markdown under its `docs/`, by absolute path. */
const packageDocs = (root: string) =>
  fs.readdirSync(path.join(root, 'packages')).flatMap((pkg) => {
    const dir = path.join(root, 'packages', pkg);
    const docs = path.join(dir, 'docs');
    const under = fs.existsSync(docs) ? (fs.readdirSync(docs, { recursive: true }) as string[]).filter((f) => f.endsWith('.md')) : [];
    return [path.join(dir, 'README.md'), ...under.map((f) => path.join(docs, f))].filter((f) => fs.existsSync(f));
  });

/**
 * The diagram named `name`, read from between its markers in the package docs under `root`. Throws, naming the fix, when no doc holds
 * it or more than one does.
 * @param root The repository's root folder, whose package docs are searched and from which a doc's path is said.
 * @param name The diagram's name, as its markers spell it.
 */
export const diagramFrom = (root: string, name: string) => {
  const found = packageDocs(root).flatMap((file) => {
    const block = diagramIn(fs.readFileSync(file, 'utf8'), name);
    return block === undefined ? [] : [{ file: path.relative(root, file), block }];
  });
  if (found.length === 0)
    throw new Error(
      `no package doc holds the diagram ${name} between <!-- diagram:${name}:begin … --> and <!-- diagram:${name}:end -->: ` +
        "name a machine whose package's docs hold its diagram (packages/*/README.md, packages/*/docs/)",
    );
  if (found.length > 1) throw new Error(`the diagram ${name} is held in ${found.map((f) => f.file).join(' and ')}: give it one home`);
  return found[0].block;
};

/** The SVG of one `mermaid` fence of the page at `page`, or an error naming the page, the diagram and what to change. */
const drawn = (root: string, page: string, code: Code, nth: number) => {
  const name = NAMED.exec(code.meta ?? '')?.[1];
  const what = name ? `the diagram ${name}` : 'a mermaid fence';
  if (name && code.value.trim()) throw new Error(`${page}: ${what} is read from its markers: leave its fence empty`);
  const header = code.value.trim().split('\n')[0].trim();
  if (!name && !DRAWN.test(header))
    throw new Error(
      `${page}: ${what} opens with ${header}: a diagram drawn on a page is a flowchart or a sequence; ` +
        "a state machine's diagram is its code's, a fence ```mermaid diagram=<name>",
    );
  try {
    const source = name ? diagramFrom(root, name) : code.value;
    return { type: 'html', value: figureOf(source, `diagram-${nth}-`) } satisfies Html;
  } catch (error) {
    throw new Error(`${page}: ${what} does not draw: ${(error as Error).message}`, { cause: error });
  }
};

/** Replaces each `mermaid` fence under `node` by what `draw` makes of it, depth first. */
const drawEach = (node: Parent, draw: (code: Code) => Html) => {
  node.children.forEach((child, i) => {
    if (child.type === 'code' && child.lang === 'mermaid') node.children[i] = draw(child);
    else if ('children' in child) drawEach(child, draw);
  });
};

/**
 * The remark plugin that draws every `mermaid` fence of a page as an SVG, before the code blocks are highlighted.
 * @param options.root The repository's root, where the package docs that hold the state machines' diagrams are.
 */
export const remarkMermaid =
  ({ root }: { root: string }) =>
  (tree: Root, file: { path?: string }) => {
    let nth = 0;
    drawEach(tree, (code) => drawn(root, path.relative(root, file.path ?? 'a page'), code, (nth += 1)));
  };
