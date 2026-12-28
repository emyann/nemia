/**
 * What this package's source may not hold, so that a surface with no Vite, no router and no board draws it, a server page included: a
 * router, a query client or the api's client; `import.meta`; the board's `@/`; and, in a file with no `"use client"`, a hook called, a
 * context made, or a function of the file given to a handler prop. A handler passed through from the file's own props is let through:
 * the page that draws the part decides it. A story is held to the imports and not to the directive: Storybook alone runs it, in a browser.
 * The kit's scripts (`.mjs`) run in Node alone and are not read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isArrowFunction,
  isCallExpression,
  isExpressionStatement,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxExpression,
  isMetaProperty,
  isPropertyAccessExpression,
  isStringLiteral,
  isVariableDeclaration,
  type Node,
} from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';
import { importsIn, withoutComments } from 'test-kit/imports';

const home = path.resolve(import.meta.dirname, '..');

/** Modules that only the board, or an app with its router and its api, gives. */
const APP_ONLY = /^(?:@tanstack\/|react-router|next\/|wouter|swr|@\/)/;

/** The api's one client, taken from the objects' entry, whose shapes and words a part may import. */
const API_CLIENT = /\bimport\s*\{[^}]*\bapiClient\b[^}]*\}\s*from\s*['"]objects['"]/;

const isFunction = (node: Node | undefined) => node !== undefined && (isArrowFunction(node) || isFunctionExpression(node));

/** What in `text`, the source of `file`, a surface outside the board could not run: what each is, in the order it is written. */
function breaks(file: string, text: string) {
  const source = parsed(file, text);
  const out = importsIn(text)
    .filter(({ spec }) => APP_ONLY.test(spec))
    .map(({ spec }) => `imports ${spec}`);
  if (API_CLIENT.test(withoutComments(text))) out.push("imports the api's client");
  const first = source.statements[0];
  const client =
    file.endsWith('.stories.tsx') ||
    (first !== undefined && isExpressionStatement(first) && isStringLiteral(first.expression) && first.expression.text === 'use client');
  const own = new Set<string>();
  const declare = (node: Node) => {
    if (isFunctionDeclaration(node) && node.name) own.add(node.name.text);
    if (isVariableDeclaration(node) && isIdentifier(node.name) && isFunction(node.initializer)) own.add(node.name.text);
    node.forEachChild(declare);
  };
  declare(source);
  const visit = (node: Node) => {
    if (isMetaProperty(node)) out.push('reads import.meta');
    if (!client && isCallExpression(node)) {
      const called = isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      if (isIdentifier(called) && /^(?:use[A-Z]\w*|createContext)$/.test(called.text)) out.push(`calls ${called.text}`);
    }
    if (!client && isJsxAttribute(node) && isIdentifier(node.name) && /^on[A-Z]/.test(node.name.text)) {
      const given = node.initializer && isJsxExpression(node.initializer) ? node.initializer.expression : undefined;
      if (isFunction(given) || (given && isIdentifier(given) && own.has(given.text))) out.push(`gives ${node.name.text} a function`);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return out;
}

test('REFUSED: a router, a query client, the api, import.meta and @/, with or without the directive', () => {
  const client = (text: string) => breaks('src/x.tsx', `"use client";\n${text}`).length;
  assert.equal(client("import { Link } from '@tanstack/react-router';"), 1, 'a router');
  assert.equal(client("import { useQuery } from '@tanstack/react-query';"), 1, 'a query client');
  assert.equal(client("import { apiClient } from 'objects';"), 1, "the api's client");
  assert.equal(client("import type { Run } from 'objects';"), 0, 'a shape the api serves');
  assert.equal(client('const dev = import.meta.env.DEV;'), 1, 'import.meta');
  assert.equal(client("import { cn } from '@/lib/utils';"), 1, "the board's alias");
});

test('REFUSED: with no directive, a hook, a context and a handler of the file; with it, and passed through, each let through', () => {
  const hook = "import React, { useState } from 'react';\nexport const X = () => { const [a] = useState(0); return a; };";
  const planted = {
    hook,
    hookOfReact: "import React from 'react';\nexport const X = () => React.useId();",
    context: "import { createContext } from 'react';\nexport const C = createContext(null);",
    inline: 'export const X = () => <button onClick={() => {}} />;',
    named: 'export function X() { function press() {} return <button onClick={press} />; }',
  };
  for (const [name, text] of Object.entries(planted)) {
    assert.equal(breaks('src/x.tsx', text).length, 1, name);
    assert.deepEqual(breaks('src/x.tsx', `"use client";\n${text}`), [], `${name}, in a client file`);
  }
  assert.deepEqual(breaks('src/x.tsx', 'export const X = ({ onClose }) => <View onClose={onClose} onPress={undefined} />;'), []);
});

test('REFUSED: a story that takes the router; let through: its own state with no directive', () => {
  assert.equal(breaks('src/parts/X.stories.tsx', "import { Link } from '@tanstack/react-router';").length, 1);
  assert.deepEqual(breaks('src/parts/X.stories.tsx', "import { useState } from 'react';\nexport const X = () => useState(0)[0];"), []);
});

test('no file of the package holds any of them, the kit and the parts read whole', () => {
  const files = fs
    .readdirSync(path.join(home, 'src'), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name));
  assert.ok(
    files.some((file) => file.endsWith('DialogContent.tsx')),
    'the scan reads the kit',
  );
  assert.ok(
    files.some((file) => file.endsWith('Questions.tsx')),
    'and the parts',
  );
  assert.deepEqual(
    files.flatMap((file) => breaks(file, fs.readFileSync(file, 'utf8')).map((what) => `${path.relative(home, file)} ${what}`)),
    [],
  );
});
