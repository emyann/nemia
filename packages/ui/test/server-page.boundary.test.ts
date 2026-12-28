/**
 * The kit on a page a server draws, with no Next in the repository to draw it: a page bundled under React's `react-server` condition,
 * as a server framework bundles it, where each file that says `"use client"` is a reference in place of its code. The page's own parts
 * run on that React, which holds no state and no context, and what they leave for the client is then drawn to HTML in Node, with no
 * `window`. It holds the kit to the contract such a framework reads, and is no test of a framework's own build.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, type Plugin } from 'esbuild';
import { cloneElement, createElement, Fragment, isValidElement, type ComponentType, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { scratch } from 'test-kit/scratch';
import * as kit from 'ui/ds';
import shaped from '../stories/shaped.json' with { type: 'json' };

const home = path.resolve(import.meta.dirname, '..');

/** A client file's export as the server sees it: which file, by its path from the package, and which name. */
type Reference = { client: { file: string; name: string } };

const isReference = (type: unknown): type is Reference => typeof type === 'function' && 'client' in type;

/** A file's directive, past the comments that may stand before it. */
const CLIENT = /^(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*\n)*["']use client["']/;

/** Each file that opens with `"use client"` as references to its exports, none of its code. */
const clientReferences: Plugin = {
  name: 'client-references',
  setup(within) {
    within.onLoad({ filter: /\.tsx?$/ }, async ({ path: file }) => {
      if (!CLIENT.test(fs.readFileSync(file, 'utf8'))) return undefined;
      const { metafile } = await build({ entryPoints: [file], write: false, metafile: true, format: 'esm', outdir: home });
      const names = Object.values(metafile.outputs).flatMap((output) => output.exports);
      const at = JSON.stringify(path.relative(home, file));
      const reference = (name: string) => {
        const called = "() => { throw new Error('a client export called on the server'); }";
        return `Object.assign(${called}, { client: { file: ${at}, name: ${JSON.stringify(name)} } })`;
      };
      return {
        loader: 'js',
        contents: names.map((name) => `export ${name === 'default' ? 'default' : `const ${name} =`} ${reference(name)};`).join('\n'),
      };
    });
  },
};

/** The page `source` exports as `Page`, bundled for a server that renders React's server components. */
async function serverPage(source: string) {
  const dir = scratch('ui-server-page-');
  const outfile = path.join(dir, 'page.mjs');
  await build({
    stdin: { contents: source, loader: 'tsx', resolveDir: home, sourcefile: 'page.tsx' },
    bundle: true,
    outfile,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    conditions: ['react-server'],
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [clientReferences],
    logLevel: 'silent',
  });
  const { Page } = (await import(pathToFileURL(outfile).href)) as { Page: () => ReactNode };
  return Page;
}

/** The client files a page left for the browser, by path, as `drawn` meets them. */
type Met = Set<string>;

/** `node` with each server part run, and each reference put back as the client's own part, which the browser would load. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its own type cannot be inferred
async function drawn(node: ReactNode, met: Met): Promise<ReactNode> {
  if (Array.isArray(node)) {
    const children = await Promise.all(node.map((child: ReactNode) => drawn(child, met)));
    return createElement(Fragment, null, ...children);
  }
  if (!isValidElement<Record<string, ReactNode>>(node)) return node;
  const { type, props } = node;
  if (typeof type === 'function' && !isReference(type)) return drawn((type as (given: typeof props) => ReactNode)(props), met);
  const given = Object.fromEntries(
    await Promise.all(
      Object.entries(props).map(async ([name, value]) => {
        const held = isValidElement(value) || Array.isArray(value);
        return [name, held ? await drawn(value, met) : value] as const;
      }),
    ),
  );
  if (!isReference(type)) return typeof type === 'string' ? cloneElement(node, given) : createElement(type, given);
  met.add(type.client.file);
  const client = (await import(path.join(home, type.client.file))) as Record<string, ComponentType<typeof given>>;
  return createElement(client[type.client.name], given);
}

test('a server page draws a title, a card, a badge and an empty state, only their views left to the client', async () => {
  const Page = await serverPage(`
    import { Badge, Body, Card, CardContent, EmptyState, Title } from 'ui/ds';
    export const Page = () => (
      <main>
        <Title>Runs</Title>
        <Body>What ran today.</Body>
        <Card><CardContent headline="Landed" supportingText="By hand" /></Card>
        <Badge>3</Badge>
        <EmptyState title="Nothing waits" />
      </main>
    );`);
  const met: Met = new Set();
  const html = renderToString(await drawn(createElement(Page), met));
  for (const said of ['Runs', 'What ran today.', 'Landed', 'By hand', '3', 'Nothing waits']) assert.ok(html.includes(said), said);
  assert.ok(met.size > 0, 'the page left parts for the client');
  assert.deepEqual(
    [...met].filter((file) => !file.endsWith('View.tsx')),
    [],
  );
});

test('a server page draws a whole view from data that came through JSON, every shaped field in it, with no function handed', async () => {
  const { view, ...data } = shaped;
  const wire = JSON.stringify({ view, plain: { state: 'settled', data: { run: 'r-1', ...data } } });
  const Page = await serverPage(`
    import { WholeView } from 'ui/parts';
    const { view, plain } = JSON.parse(${JSON.stringify(wire)});
    export const Page = () => <WholeView view={view} plain={plain} />;`);
  assert.ok(!('window' in globalThis));
  const html = renderToString(await drawn(createElement(Page), new Set()));
  assert.match(html, /data-budget="review"/);
  assert.match(html, /data-change="/);
  assert.match(html, /data-ask="place"/);
  assert.match(html, /data-option="/);
  assert.ok(html.includes(shaped.output.evidence[0]), 'a list of its own words');
  assert.doesNotMatch(html, /type="(?:text|checkbox|radio)"/, 'it is read, never answered');
});

test('REFUSED: a page part that holds state with no directive', async () => {
  const Page = await serverPage(`
    import { useState } from 'react';
    import { Body } from 'ui/ds';
    export const Page = () => { const [n] = useState(3); return <Body>{n}</Body>; };`);
  await assert.rejects(drawn(createElement(Page), new Set()));
});

test('a card, text, a button and a checkbox are drawn to HTML in Node, with no window', () => {
  assert.ok(!('window' in globalThis));
  const { Body, Button, Card, Checkbox } = kit;
  const html = renderToString(
    createElement(
      Card,
      null,
      createElement(Body, null, 'Ready'),
      createElement(Button, null, 'Start'),
      createElement(Checkbox, null, 'Keep the branch'),
    ),
  );
  for (const said of ['Ready', 'Start', 'Keep the branch', '<button', 'type="checkbox"']) assert.ok(html.includes(said), said);
});
