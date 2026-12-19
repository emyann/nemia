/**
 * The docs draw a state machine from its own markers and a hand-drawn flowchart as written, and a diagram Pele cannot read, a
 * name no doc holds, a name two docs hold, or a state diagram drawn by hand fails the page, naming it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Code, Html, Root } from 'mdast';
import { parse } from 'pele';
import { bundled, diagramFrom, diagramIn, remarkMermaid } from '../src/mermaid.ts';
import { scratch } from 'test-kit/scratch';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** A marker pair around `body`, in the shape the package docs keep. */
const marked = (name: string, body: string) =>
  [`<!-- diagram:${name}:begin — generated -->`, '```mermaid', body, '```', `<!-- diagram:${name}:end -->`].join('\n');

/** A scratch repository whose package docs are `docs`, by path from its root. */
const repoWith = (docs: Record<string, string>) => {
  const root = scratch('docs-mermaid-');
  for (const [file, text] of Object.entries(docs)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  return root;
};

/** A page of one `mermaid` fence with `meta` and `body`, run through the plugin at `root`: what replaced the fence. */
const drawnPage = (root: string, meta: string | null, body: string) => {
  const code: Code = { type: 'code', lang: 'mermaid', meta, value: body };
  const tree: Root = { type: 'root', children: [{ type: 'blockquote', children: [code] }] };
  remarkMermaid({ root })(tree, { path: path.join(root, 'apps/docs/src/content/docs/page.mdx') });
  const quote = tree.children[0];
  assert.ok(quote.type === 'blockquote');
  return quote.children[0];
};

/** The markdown under a package's `docs/`, by path from `packages/`. */
const docsOf = (pkg: string) => {
  const docs = path.join(ROOT, 'packages', pkg, 'docs');
  return fs.existsSync(docs)
    ? (fs.readdirSync(docs, { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).map((f) => path.join(pkg, 'docs', f))
    : [];
};

/** The message `fn` throws. */
const thrown = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as Error).message;
  }
  return assert.fail('it threw nothing');
};

test('diagramIn reads only its own name’s block', () => {
  const text = ['prose', marked('one', 'stateDiagram-v2\n  a --> b'), 'more', marked('two', 'stateDiagram-v2\n  c --> d')].join('\n');
  assert.equal(diagramIn(text, 'one'), 'stateDiagram-v2\n  a --> b');
  assert.equal(diagramIn(text, 'two'), 'stateDiagram-v2\n  c --> d');
  assert.equal(diagramIn(text, 'on'), undefined, 'a name that is the start of another is not it');
  assert.equal(diagramIn(text, 'three'), undefined);
});

test('REFUSED: a broken fence, an unknown diagram, a diagram in two docs and a state diagram drawn by hand each throw, naming the fix', () => {
  const root = repoWith({
    'packages/a/README.md': marked('twice', 'stateDiagram-v2\n  a --> b'),
    'packages/b/docs/deep/notes.md': marked('twice', 'stateDiagram-v2\n  a --> b'),
    'packages/b/docs/machine.md': marked('once', 'stateDiagram-v2\n  a --> b'),
  });
  assert.equal(diagramFrom(root, 'once'), 'stateDiagram-v2\n  a --> b');
  assert.equal(
    thrown(() => diagramFrom(root, 'no-such-machine')),
    'no package doc holds the diagram no-such-machine between <!-- diagram:no-such-machine:begin … --> and ' +
      "<!-- diagram:no-such-machine:end -->: name a machine whose package's docs hold its diagram (packages/*/README.md, packages/*/docs/)",
  );
  assert.equal(
    thrown(() => diagramFrom(root, 'twice')),
    'the diagram twice is held in packages/a/README.md and packages/b/docs/deep/notes.md: give it one home',
  );
  const page = 'apps/docs/src/content/docs/page.mdx';
  const broken = thrown(() => drawnPage(root, null, 'flowchart LR\n  a --> b\n  a --> '));
  assert.ok(broken.startsWith(`${page}: a mermaid fence does not draw: `) && broken.includes('line 3'), broken);
  assert.match(
    thrown(() => drawnPage(root, 'diagram=no-such-machine', '')),
    /^apps\/docs\/src\/content\/docs\/page\.mdx: the diagram no-such-machine does not draw: no package doc holds the diagram no-such-machine /,
    'an unknown name fails the page that names it',
  );
  assert.equal(
    thrown(() => drawnPage(root, null, 'stateDiagram-v2\n  a --> b')),
    `${page}: a mermaid fence opens with stateDiagram-v2: a diagram drawn on a page is a flowchart or a sequence; ` +
      "a state machine's diagram is its code's, a fence ```mermaid diagram=<name>",
  );
  assert.equal(
    thrown(() => drawnPage(root, 'diagram=once', 'stateDiagram-v2\n  a --> b')),
    `${page}: the diagram once is read from its markers: leave its fence empty`,
  );
});

test('a state diagram has one arrow from a state to another, its labels stacked, and any other diagram is as written', () => {
  assert.equal(
    bundled('stateDiagram-v2\n  [*] --> a\n  a --> b: GO\n  b --> a\n  a --> b: RUN [ready]\n  a --> a: WAIT'),
    'stateDiagram-v2\n  [*] --> a\n  a --> b: GO<br/>RUN [ready]\n  b --> a\n  a --> a: WAIT',
  );
  const flow = 'flowchart LR\n  a --> b\n  a --> b';
  assert.equal(bundled(flow), flow);
});

test('every diagram the packages’ docs hold is one Pele reads, on a page or not', () => {
  const held = fs
    .readdirSync(path.join(ROOT, 'packages'))
    .flatMap((pkg) => [path.join(pkg, 'README.md'), ...docsOf(pkg)])
    .filter((file) => fs.existsSync(path.join(ROOT, 'packages', file)))
    .flatMap((file) => {
      const text = fs.readFileSync(path.join(ROOT, 'packages', file), 'utf8');
      return [...text.matchAll(/^<!-- diagram:([\w-]+):begin/gm)].map((m) => ({ name: m[1], source: diagramIn(text, m[1]) ?? '' }));
    });
  assert.ok(held.length > 5, 'the docs hold diagrams');
  for (const { name, source } of held) assert.doesNotThrow(() => parse(source), name);
});

test('a hand-drawn flowchart and both code-drawn diagrams render, each into an SVG holding its own words', () => {
  const flow = drawnPage(ROOT, null, 'flowchart LR\n  card[A card] --> landing[A landing]') as Html;
  assert.equal(flow.type, 'html');
  assert.match(
    flow.value,
    /^<figure class="diagram not-content"><div class="drawing"><svg[\s\S]*A landing[\s\S]*<\/svg><\/div><\/figure>$/,
  );
  for (const [name, state] of [
    ['lifecycle', 'input-required'],
    ['nemia', 'untrusted'],
  ]) {
    assert.match(diagramFrom(ROOT, name), /^stateDiagram-v2\n/, `${name} is read from its markers`);
    const drawn = drawnPage(ROOT, `diagram=${name}`, '') as Html;
    assert.equal(drawn.type, 'html');
    assert.ok(drawn.value.includes('<svg') && drawn.value.includes(state), `${name} draws ${state}`);
  }
});

test('REFUSED: a drawn figure keeps no style of its own, which a page would print as an attribute and which fetches a font', () => {
  for (const [meta, body] of [
    [null, 'flowchart LR\n  card[A card] --> landing[A landing]'],
    ['diagram=lifecycle', ''],
    ['diagram=nemia', ''],
  ] as const) {
    const drawn = drawnPage(ROOT, meta, body) as Html;
    assert.doesNotMatch(drawn.value, /<style/, `${meta ?? 'a flowchart'} carries no style element`);
    assert.doesNotMatch(drawn.value, /@import|url\(['"]?https?:/, `${meta ?? 'a flowchart'} fetches nothing`);
  }
});

test('every colour and face a drawing reads is one the site’s stylesheet gives', () => {
  const css = fs.readFileSync(path.join(import.meta.dirname, '..', 'src', 'styles', 'board.css'), 'utf8');
  const read = new Set(
    [
      drawnPage(ROOT, null, 'flowchart LR\n  a[A] --> b{B}'),
      drawnPage(ROOT, null, 'sequenceDiagram\n  A->>B: hello'),
      drawnPage(ROOT, 'diagram=lifecycle', ''),
      drawnPage(ROOT, 'diagram=runtime-model', ''),
    ].flatMap((node) => [...(node as Html).value.matchAll(/var\((--pele-[\w-]+)/g)].map((m) => m[1])),
  );
  assert.ok(read.size > 0, 'the drawings read variables');
  for (const name of read) assert.match(css, new RegExp(`${name}:`), `${name} is given`);
});

test('a diagram far wider than the column takes the zoom, and one that fits does not', () => {
  assert.match((drawnPage(ROOT, 'diagram=lifecycle', '') as Html).value, /<div class="drawing" data-zoom>/);
  assert.doesNotMatch((drawnPage(ROOT, null, 'flowchart LR\n  card[A card] --> landing[A landing]') as Html).value, /data-zoom/);
});

test('two diagrams of a page share no id', () => {
  const fence = { type: 'code', lang: 'mermaid', value: 'flowchart LR\n  a --> b' } as const;
  const tree: Root = { type: 'root', children: [{ ...fence }, { ...fence }] };
  remarkMermaid({ root: ROOT })(tree, {});
  const ids = tree.children.map((node) => new Set([...(node as Html).value.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  assert.deepEqual(
    [...ids[0]].filter((id) => ids[1].has(id)),
    [],
  );
});
