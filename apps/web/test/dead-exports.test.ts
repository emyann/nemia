/**
 * No export of the board's `src` is dead: each name a file of `src` exports — a value, a type or an interface — is imported by another
 * file of `src`, `test`, `.storybook` or `contracts` (or `vite.config.ts`), else it is refused (`deadExports`). A name used only in its
 * own file is unexported there, and one used nowhere is deleted.
 *
 * What counts as an import of a name: a named import (`import { a as b }`, its original name), a default import, a namespace import
 * (`import * as ns`, each `ns.name` it reads, or every name when `ns` is passed whole), a dynamic `import()` (the names an object
 * pattern takes from it, each `ns.name` of the binding it is awaited into, or every name when it is read whole) and an import type
 * (`import('…').Name`, or every name for `typeof import('…')`). A door re-exports: `export { a } from` is an export of the door, judged
 * as one, whose use is a use of the name where it is declared; `export *` and `export type *` hand every name of their module on and
 * are not judged at the door, so a name reached through one is used when some file imports it through the door or from its own file. A
 * module read whole through `export type *` (`Object.keys` of the api's door, say) has its types read and none of its values. The doors
 * of `OFFERED` are read whole.
 *
 * Exempt (`exempt`): the vendored folders `components/ui/` (shadcn's, with the kit under `ui/ds/`) and `components/ai-elements/`, kept
 * as shipped, whose unused parts are the vendor's; a story's exports, which Storybook reads by its glob; `main.tsx`, the page's entry
 * that nothing imports; `routeTree.gen.ts`, written by TanStack's plugin; a route file's `Route`, which the plugin reads by name; and a
 * type the board's glossary table names (`glossary.json`), which the docs' tests require its workspace to export; and an export whose
 * own doc says `@public`, the repository's tag for a name kept for a reader this guard cannot see (tsverify proves a contract's
 * function through its export).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolved } from 'test-kit/imports';
import {
  SyntaxKind,
  isAwaitExpression,
  isCallExpression,
  isExportAssignment,
  isExportDeclaration,
  isIdentifier,
  isImportDeclaration,
  isImportTypeNode,
  isInterfaceDeclaration,
  isLiteralTypeNode,
  isNamedExports,
  isNamedImports,
  isNamespaceImport,
  isObjectBindingPattern,
  isOmittedExpression,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isQualifiedName,
  isStringLiteral,
  isTypeAliasDeclaration,
  isVariableDeclaration,
  isVariableStatement,
} from 'tsrs/ast';
import type { BindingName, CallExpression, Identifier, ModifiersBase, Node, QualifiedName, SourceFile } from 'tsrs/ast';
import { parsed } from 'test-kit/compiler';

const WEB = path.join(import.meta.dirname, '..');

/** The folders whose files import the source, as named from `apps/web`, and the one file beside them that does. */
const IMPORTERS = ['src', 'test', '.storybook', 'contracts'];
const CONFIG = 'vite.config.ts';

/**
 * The doors read whole, as if a file imported every name they hand on: the look's door offers each part of the look, used yet or not,
 * as the board's `CLAUDE.md`, *The look's parts*, names them for a page to take.
 */
const OFFERED = ['src/components/look/index.ts'];

/** The types the board's glossary table names, each of which the docs' tests require `src` to export. */
const GLOSSARY_TYPES = new Set(
  (JSON.parse(fs.readFileSync(path.join(WEB, 'glossary.json'), 'utf8')) as { terms: Array<{ type?: string }> }).terms.flatMap((t) =>
    t.type ? [t.type] : [],
  ),
);

/** The doc block that ends right before a statement, nothing but blank space between: its own doc, not a trailing or line comment. */
const OWN_DOC = /\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*$/;

/** Whether an export of `file` named `name` is spared the guard (the module's comment says why for each). */
const exempt = (file: string, name: string) =>
  GLOSSARY_TYPES.has(name) ||
  file.startsWith('src/components/ui/') ||
  file.startsWith('src/components/ai-elements/') ||
  file.endsWith('.stories.tsx') ||
  file === 'src/main.tsx' ||
  file === 'src/routeTree.gen.ts' ||
  (file.startsWith('src/routes/') && name === 'Route');

/** Every `.ts` and `.tsx` file under the importers, by its path from `apps/web`, with its text. */
function treeTexts() {
  const files = IMPORTERS.flatMap((dir) =>
    fs.readdirSync(path.join(WEB, dir), { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f.split(path.sep).join('/')}`),
  )
    .filter((f) => /\.tsx?$/.test(f))
    .concat(CONFIG)
    .sort();
  return new Map(files.map((f) => [f, fs.readFileSync(path.join(WEB, f), 'utf8')])) satisfies Map<string, string>;
}

/** The file of `texts` a specifier in `file` names: `@/` is `src/`, a relative path is read from `file`, an extension may be left off. */
function target(texts: ReadonlyMap<string, string>, file: string, spec: string) {
  const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : resolved(file, spec);
  if (base === undefined) return undefined satisfies string | undefined;
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((f) => texts.has(f)) satisfies
    | string
    | undefined;
}

/** The modifiers a node is written with, where it takes any. */
const modifiersOf = (node: Node) => (node as Partial<ModifiersBase>).modifiers ?? [];

/** Whether a node carries the `export` keyword. */
const exported = (node: Node) => modifiersOf(node).some((m) => m.kind === SyntaxKind.ExportKeyword);

/** A name read off a module: `'*'` stands for every name it has, `'*type'` for every type it declares. */
type Use = { file: string; name: string };

/**
 * What one file says about modules: the names it declares as exports (those of a type or an interface again under `types`), the names it
 * re-exports, the modules it re-exports every name of (`typeOnly` for `export type *`), and the names it reads off other modules.
 */
type Facts = {
  declared: string[];
  documentedPublic: string[];
  types: string[];
  forwarded: { name: string; from: string; as: string }[];
  stars: { from: string; typeOnly: boolean }[];
  uses: Use[];
};

/** Every name bound by a declaration's name, a destructured `const` included. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const boundNames = (name: BindingName): string[] =>
  isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((e) => (isOmittedExpression(e) || e.name === undefined ? [] : boundNames(e.name)));

/** The names `binding` reads off a namespace in `sf`: each `binding.name`, or every name when the binding is read whole. */
function namespaceReads(sf: SourceFile, binding: Identifier) {
  const names: string[] = [];
  const visit = (node: Node) => {
    if (isIdentifier(node) && node !== binding && node.text === binding.text) {
      const parent = node.parent;
      if (isPropertyAccessExpression(parent) && parent.expression === node) names.push(parent.name.text);
      else if (isQualifiedName(parent) && parent.left === node) names.push(parent.right.text);
      else if (!(isPropertyAccessExpression(parent) && parent.name === node)) names.push('*');
    }
    node.forEachChild(visit);
  };
  visit(sf);
  return names satisfies string[];
}

/** What `file` declares, re-exports and imports, read by tsrs's parser; a specifier outside `texts` is a package and is let be. */
function factsOf(texts: ReadonlyMap<string, string>, file: string) {
  const sf = parsed(file, texts.get(file) ?? '');
  const facts: Facts = { declared: [], documentedPublic: [], types: [], forwarded: [], stars: [], uses: [] };
  const to = (spec: Node | undefined) =>
    (spec !== undefined && isStringLiteral(spec) ? target(texts, file, spec.text) : undefined) satisfies string | undefined;
  const use = (from: string | undefined, names: string[]) => {
    if (from !== undefined) for (const name of names) facts.uses.push({ file: from, name });
  };
  for (const statement of sf.statements) {
    if (isImportDeclaration(statement)) {
      const from = to(statement.moduleSpecifier);
      const clause = statement.importClause;
      if (clause?.name) use(from, ['default']);
      const bindings = clause?.namedBindings;
      if (bindings && isNamespaceImport(bindings)) use(from, namespaceReads(sf, bindings.name));
      if (bindings && isNamedImports(bindings))
        use(
          from,
          bindings.elements.map((e) => (e.propertyName ?? e.name).text),
        );
    } else if (isExportDeclaration(statement)) {
      const from = to(statement.moduleSpecifier);
      const clause = statement.exportClause;
      if (statement.moduleSpecifier === undefined && clause && isNamedExports(clause))
        facts.declared.push(...clause.elements.map((e) => e.name.text));
      else if (from !== undefined && clause === undefined) facts.stars.push({ from, typeOnly: statement.isTypeOnly });
      else if (from !== undefined && clause && isNamedExports(clause))
        facts.forwarded.push(...clause.elements.map((e) => ({ name: (e.propertyName ?? e.name).text, from, as: e.name.text })));
      else if (from !== undefined) use(from, ['*']);
    } else if (isExportAssignment(statement)) facts.declared.push('default');
    else if (exported(statement)) {
      const before = facts.declared.length;
      const isDefault = modifiersOf(statement).some((m) => m.kind === SyntaxKind.DefaultKeyword);
      if (isDefault) facts.declared.push('default');
      else if (isVariableStatement(statement))
        facts.declared.push(...statement.declarationList.declarations.flatMap((d) => boundNames(d.name)));
      else if ('name' in statement && statement.name && isIdentifier(statement.name as Node)) {
        facts.declared.push((statement.name as Identifier).text);
        if (isTypeAliasDeclaration(statement) || isInterfaceDeclaration(statement)) facts.types.push(statement.name.text);
      }
      if (OWN_DOC.exec(sf.text.slice(statement.pos, statement.getStart(sf)))?.[0].includes('@public'))
        facts.documentedPublic.push(...facts.declared.slice(before));
    }
  }
  const visit = (node: Node) => {
    if (isImportTypeNode(node) && isLiteralTypeNode(node.argument)) {
      const from = to(node.argument.literal);
      const qualifier = node.qualifier;
      use(from, [qualifier === undefined ? '*' : isIdentifier(qualifier) ? qualifier.text : leftmost(qualifier)]);
    } else if (isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword) {
      use(to(node.arguments[0]), dynamicReads(sf, node));
    }
    node.forEachChild(visit);
  };
  visit(sf);
  return facts satisfies Facts;
}

/** The first name of a qualified name: `A` of `A.B.C`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const leftmost = (name: QualifiedName): string => (isIdentifier(name.left) ? name.left.text : leftmost(name.left));

/** The names a dynamic `import()` is read for: an object pattern's, a binding's reads, a member read at once, else every name. */
function dynamicReads(sf: SourceFile, call: CallExpression) {
  const awaited = isAwaitExpression(call.parent) ? call.parent : undefined;
  const holder = awaited?.parent;
  if (holder && isVariableDeclaration(holder)) {
    if (isObjectBindingPattern(holder.name))
      return holder.name.elements
        .map((e) => (e.propertyName && isIdentifier(e.propertyName) ? e.propertyName : e.name))
        .map((n) => (n !== undefined && isIdentifier(n) ? n.text : '*')) satisfies string[];
    if (isIdentifier(holder.name)) return namespaceReads(sf, holder.name) satisfies string[];
  }
  const paren = awaited && isParenthesizedExpression(awaited.parent) ? awaited.parent : undefined;
  if (paren && isPropertyAccessExpression(paren.parent)) return [paren.parent.name.text] satisfies string[];
  return ['*'] satisfies string[];
}

/** Each export of `src` that no other file imports, as `<file>: <name>`, read from `texts` (paths from `apps/web`). */
function deadExports(texts: ReadonlyMap<string, string>) {
  const facts = new Map([...texts.keys()].map((file) => [file, factsOf(texts, file)]));
  const key = (file: string, name: string) => `${file}\0${name}`;
  const used = new Set<string>();
  const pending: Use[] = [...facts].flatMap(([file, f]) => f.uses.filter((u) => u.file !== file));
  pending.push(...OFFERED.filter((door) => facts.has(door)).map((door) => ({ file: door, name: '*' })));
  while (pending.length > 0) {
    const { file, name } = pending.pop() as Use;
    if (used.has(key(file, name))) continue;
    used.add(key(file, name));
    const f = facts.get(file);
    if (f === undefined) continue;
    if (name === '*type') {
      pending.push(...f.types.map((type) => ({ file, name: type })));
      pending.push(...f.stars.map((star) => ({ file: star.from, name })));
      continue;
    }
    for (const fwd of f.forwarded) if (name === '*' || fwd.as === name) pending.push({ file: fwd.from, name: fwd.name });
    for (const star of f.stars) pending.push({ file: star.from, name: name === '*' && star.typeOnly ? '*type' : name });
  }
  return [...facts]
    .filter(([file]) => file.startsWith('src/'))
    .flatMap(([file, f]) =>
      [...f.declared, ...f.forwarded.map((fwd) => fwd.as)]
        .filter(
          (name) => !exempt(file, name) && !f.documentedPublic.includes(name) && !used.has(key(file, '*')) && !used.has(key(file, name)),
        )
        .map((name) => `${file}: ${name}`),
    )
    .sort() satisfies string[];
}

test('every export of src is imported by another file of src, test, .storybook or contracts', () => {
  assert.deepEqual(
    deadExports(treeTexts()),
    [],
    'unexport each name used only in its own file, and delete each used nowhere; an export a framework reads by name goes in exempt, with why',
  );
});

test('REFUSED: an export no file imports, one only its own file reads, a door re-export not taken through it, a value behind a type door', () => {
  const plant = new Map([
    [
      'src/lib/a.ts',
      'export const used = 1;\nexport const dead = 2;\nexport type Kept = 1;\nexport type Lost = 2;\nconst own = (x: Lost) => x;',
    ],
    ['src/lib/door.ts', "export * from './a.ts';\nexport { b, c } from './b.ts';"],
    ['src/lib/b.ts', 'export const b = 1;\nexport const c = 2;'],
    ['src/lib/types.ts', "export type * from './c.ts';"],
    ['src/lib/c.ts', 'export type Read = 1;\nexport const unread = 2;'],
    ['src/routes/x.tsx', 'export const Route = 1;\nexport const helper = 2;'],
    ['test/a.test.ts', "import { used, type Kept } from '../src/lib/door.ts';\nconst m = await import('../src/lib/b.ts');\nm.c;"],
    ['test/b.test.ts', "import * as types from '../src/lib/types.ts';\nObject.keys(types);"],
    [
      'src/lib/p.ts',
      '/** Kept for tsverify.\n * @public tsverify proves it through this export.\n */\nexport const proved = 1;\n/** Not tagged. */\nexport const untagged = 2;\nexport const a = 1; // @public\nexport const trailing = 3;\n// @public in a line comment\nexport const lineComment = 4;',
    ],
  ]);
  assert.deepEqual(deadExports(plant), [
    'src/lib/a.ts: Lost',
    'src/lib/a.ts: dead',
    'src/lib/b.ts: b',
    'src/lib/c.ts: unread',
    'src/lib/door.ts: b',
    'src/lib/door.ts: c',
    'src/lib/p.ts: a',
    'src/lib/p.ts: lineComment',
    'src/lib/p.ts: trailing',
    'src/lib/p.ts: untagged',
    'src/routes/x.tsx: helper',
  ]);
});
