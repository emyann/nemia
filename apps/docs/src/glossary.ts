/**
 * The Glossary page, drawn at build from each context's glossary table: the `glossary.json` at a context's door, read by path from the
 * repository's root, never imported. The page holds a fence ```glossary whose lines are the contexts' ids in the map's order; the
 * plugin replaces it by one section per context, its title, what it is about, and one line per term. A table the fence omits, or an
 * id no table has, fails the page's build, naming it; `typeFaults` names each term's type that its workspace does not export.
 */
import fs from 'node:fs';
import path from 'node:path';
import { API, ScriptKind } from 'tsrs/sync';
import {
  isClassDeclaration,
  isEnumDeclaration,
  isExportDeclaration,
  isFunctionDeclaration,
  isIdentifier,
  isInterfaceDeclaration,
  isNamedExports,
  isTypeAliasDeclaration,
  isVariableStatement,
  SyntaxKind,
  type ModifierLike,
  type NodeArray,
  type SourceFile,
} from 'tsrs/ast';
import type { Heading, List, ListItem, Paragraph, PhrasingContent, Root } from 'mdast';

/**
 * A spelling a term no longer has, and the card that retires it. `kept` names each path, from the repository's root, where the old
 * spelling stays on purpose — a value a record on disk still holds, a former spelling read with a hint, another sense of the word — each
 * with why: the glossary guard (`tools/guards/test/glossary.test.ts`) counts the spelling everywhere else under the table's paths.
 */
export type Retired = { spelling: string; card: string; kept?: { path: string; why: string }[] };

/**
 * What a closed state type of a row is, where a door reaches it (`tools/guards/test/machines.test.ts` holds it): `machine`, a state type
 * with its move function, its store and the store's raw writers, and its tables over the states; `worked-out`, a state computed by its
 * reader and tables; `implicit`, a lifecycle not yet one machine; `not-a-lifecycle`, a reading, with why. `files` are the type's own
 * files, by path from the repository's root, the file that declares it first.
 */
export type Lifecycle =
  | { is: 'machine'; files: string[]; move: string; store: string; writers: string[]; tables: string[] }
  | { is: 'worked-out'; files: string[]; reader: string; tables: string[] }
  | { is: 'implicit'; files: string[] }
  | { is: 'not-a-lifecycle'; why: string };

/** One row of a table: the word, what it means, the code's type for it, and the page that explains it. */
type Term = {
  term: string;
  meaning: string;
  type?: string;
  lifecycle?: Lifecycle;
  see?: { label: string; href: string };
  retired?: Retired[];
};

/** A context's glossary table, with the file it is read from, by path from the repository's root. */
export type Table = { context: string; title: string; about: string; paths: string[]; terms: Term[]; file: string };

/**
 * What is wrong with the tables or the fence: a table the fence omits, an id of the fence no table has, a term's type no file of its
 * workspace exports. `says` is the fault in words, with its fix.
 */
export type Fault = { kind: 'omitted' | 'no-table' | 'twice' | 'no-export'; context: string; type?: string; says: string };

/** Folders no table or source lives in: installed packages, build output and caches. */
const SKIPPED = new Set(['node_modules', 'dist', 'coverage']);

/**
 * The files under each of `dirs`, folders from `root`, by path from `root`: a walk of the folders, leaving out installed packages,
 * build output and every folder whose name opens with a dot. Read without git, whose calls belong to the place's code alone.
 */
const filesOf = (root: string, dirs: string[]) => {
  const out: string[] = [];
  const walk = (dir: string) => {
    const at = path.join(root, dir);
    if (!fs.existsSync(at)) return;
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || SKIPPED.has(entry.name)) continue;
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) out.push(file);
    }
  };
  for (const dir of dirs) walk(dir);
  return out;
};

/**
 * Every glossary table of the repository at `root`: each `glossary.json` under `packages/` and `apps/`, parsed, by its path.
 * @param root The repository's root folder, under whose packages/ and apps/ the tables are found and from which their paths are said.
 */
export const tablesIn = (root: string) =>
  filesOf(root, ['packages', 'apps'])
    .filter((f) => path.posix.basename(f) === 'glossary.json')
    .sort()
    .map((file) => {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      try {
        return { ...(JSON.parse(text) as Omit<Table, 'file'>), file };
      } catch (err) {
        throw new Error(`${file} is no JSON: write it as a glossary table (${String(err)})`, { cause: err });
      }
    });

/**
 * The ids a fence marked glossary lists, one a line, in its order.
 * @param fence The text inside the glossary fence of the page, one context's id a line.
 */
export const idsOf = (fence: string) =>
  fence
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/**
 * A table the fence omits, an id of the fence no table has, and an id two tables give, of which the page would draw the first alone:
 * each a fault naming the fix.
 * @param tables Every glossary table of the repository, as tablesIn reads them.
 * @param order The ids the fence lists, in its order (idsOf).
 */
export const fenceFaults = (tables: Table[], order: string[]) =>
  [
    ...tables
      .filter((t) => !order.includes(t.context))
      .map(
        (t) =>
          ({
            kind: 'omitted',
            context: t.context,
            says: `${t.file} is the table of ${t.context}, which the glossary fence omits: add ${t.context} to the fence of apps/docs/src/content/docs/docs/glossary.mdx, in the map's order`,
          }) satisfies Fault,
      ),
    ...order
      .filter((id) => !tables.some((t) => t.context === id))
      .map(
        (id) =>
          ({
            kind: 'no-table',
            context: id,
            says: `the glossary fence lists ${id}, which no glossary.json names as its context: take it off the fence, or give that context its table`,
          }) satisfies Fault,
      ),
    ...[...new Set(tables.map((t) => t.context))]
      .map((id) => tables.filter((t) => t.context === id))
      .filter((same) => same.length > 1)
      .map(
        (same) =>
          ({
            kind: 'twice',
            context: same[0].context,
            says: `${same.map((t) => t.file).join(' and ')} each give the context ${same[0].context}: give each table the id of its own context`,
          }) satisfies Fault,
      ),
  ] satisfies Fault[];

/** Text that may hold backticked names, as phrasing: each backticked span inline code, the rest text. */
const phrasing = (text: string) =>
  text
    .split(/`([^`\n]+)`/)
    .flatMap<PhrasingContent>((part, i) =>
      i % 2 === 1 ? [{ type: 'inlineCode', value: part }] : part ? [{ type: 'text', value: part }] : [],
    );

/**
 * One term's line: **term**: its meaning, its type in code where it has one, the spellings it retired, which the code says no more,
 * and the link to the page that explains it.
 */
const itemOf = (term: Term) => {
  const children: PhrasingContent[] = [
    { type: 'strong', children: [{ type: 'text', value: term.term }] },
    { type: 'text', value: ': ' },
    ...phrasing(term.meaning),
  ];
  if (term.type)
    children.push({ type: 'text', value: ' Its type: ' }, { type: 'inlineCode', value: term.type }, { type: 'text', value: '.' });
  const life = term.lifecycle;
  if (life?.is === 'machine')
    children.push(
      { type: 'text', value: ' A state machine: moved by ' },
      { type: 'inlineCode', value: life.move },
      { type: 'text', value: ', written by ' },
      { type: 'inlineCode', value: life.store },
      { type: 'text', value: '.' },
    );
  if (life?.is === 'worked-out')
    children.push({ type: 'text', value: ' Worked out by ' }, { type: 'inlineCode', value: life.reader }, { type: 'text', value: '.' });
  if (life?.is === 'implicit') children.push({ type: 'text', value: ' A lifecycle not yet one machine.' });
  if (life?.is === 'not-a-lifecycle') children.push({ type: 'text', value: ` Not a lifecycle: ${life.why.replace(/\.$/, '')}.` });
  if (term.retired?.length)
    children.push(
      { type: 'text', value: ' Retired: ' },
      ...term.retired.flatMap(
        (r, i) =>
          [
            ...(i > 0 ? [{ type: 'text', value: ', ' } as const] : []),
            { type: 'inlineCode', value: r.spelling },
          ] satisfies PhrasingContent[],
      ),
      { type: 'text', value: '.' },
    );
  if (term.see)
    children.push({ type: 'text', value: ' ' }, { type: 'link', url: term.see.href, children: [{ type: 'text', value: term.see.label }] });
  return { type: 'listItem', spread: false, children: [{ type: 'paragraph', children }] } satisfies ListItem;
};

/**
 * The page's sections, one per context in `order`: its title as a heading, what it is about, and a list of its terms.
 * @param tables Every glossary table of the repository, as tablesIn reads them.
 * @param order The ids the fence lists, in its order: a context no table has draws no section.
 */
export const glossarySections = (tables: Table[], order: string[]) =>
  order.flatMap((id) => {
    const table = tables.find((t) => t.context === id);
    if (!table) return [];
    const heading: Heading = { type: 'heading', depth: 2, children: [{ type: 'text', value: table.title }] };
    const about: Paragraph = { type: 'paragraph', children: phrasing(table.about) };
    const list: List = { type: 'list', ordered: false, spread: false, children: table.terms.map(itemOf) };
    return [heading, about, list];
  });

/** The workspace a table sits in, by path from the root: `packages/<x>` or `apps/<x>`. */
const workspaceOf = (file: string) => file.split('/').slice(0, 2).join('/');

/** A source file of a workspace that is no test: a `.ts` or `.tsx`, outside any `test/` folder and not named `*.test.*`. */
const isSource = (file: string) =>
  /\.tsx?$/.test(file) && !file.endsWith('.d.ts') && !/\.test\.tsx?$/.test(file) && !file.split('/').includes('test');

/** The names a source file exports: a type, an interface, a class, a const or let, a function, an enum, and a named re-export. */
const exportsOf = (source: SourceFile) => {
  const exported = (modifiers: NodeArray<ModifierLike> | undefined) => (modifiers ?? []).some((m) => m.kind === SyntaxKind.ExportKeyword);
  return source.statements.flatMap((node) => {
    if (isExportDeclaration(node))
      return node.exportClause && isNamedExports(node.exportClause) ? node.exportClause.elements.map((e) => e.name.text) : [];
    if (isVariableStatement(node))
      return exported(node.modifiers) ? node.declarationList.declarations.flatMap((d) => (isIdentifier(d.name) ? [d.name.text] : [])) : [];
    if (
      isTypeAliasDeclaration(node) ||
      isInterfaceDeclaration(node) ||
      isClassDeclaration(node) ||
      isFunctionDeclaration(node) ||
      isEnumDeclaration(node)
    )
      return exported(node.modifiers) && node.name ? [node.name.text] : [];
    return [];
  });
};

/**
 * Each term's type that no source file of its table's workspace exports, a fault naming the table, the type and the fix.
 * It starts one tsrs child on its first parse and closes it before it returns.
 * @param root The repository's root folder, from which each table's workspace is read.
 * @param tables Every glossary table of the repository, whose terms' types are looked for.
 */
export const typeFaults = (root: string, tables: Table[]) => {
  let api: API | undefined;
  const namesIn = (file: string, text: string) => {
    const lease = (api ??= new API()).createSourceFile(file, text, { scriptKind: file.endsWith('x') ? ScriptKind.TSX : ScriptKind.TS });
    try {
      return exportsOf(lease.sourceFile);
    } finally {
      lease.dispose();
    }
  };
  const exports = new Map<string, Set<string>>();
  const exportedBy = (workspace: string) => {
    let names = exports.get(workspace);
    if (!names) {
      names = new Set(
        filesOf(root, [workspace])
          .filter(isSource)
          .flatMap((f) => namesIn(f, fs.readFileSync(path.join(root, f), 'utf8'))),
      );
      exports.set(workspace, names);
    }
    return names;
  };
  try {
    return tables.flatMap((table) =>
      table.terms.flatMap(
        (term) =>
          (term.type && !exportedBy(workspaceOf(table.file)).has(term.type)
            ? [
                {
                  kind: 'no-export',
                  context: table.context,
                  type: term.type,
                  says: `${table.file}: the term ${term.term} names the type ${term.type}, which no source of ${workspaceOf(table.file)} exports: name a type it exports, or take the type off`,
                },
              ]
            : []) satisfies Fault[],
      ),
    ) satisfies Fault[];
  } finally {
    api?.close();
  }
};

/**
 * The remark plugin that draws a page's ```glossary fence as one section per context, from the tables under `root`, before the
 * headings are given their slugs; a table the fence omits or an id with no table fails the page's build, naming it.
 * @param options.root The repository's root, where the glossary tables are.
 */
export const remarkGlossary =
  ({ root }: { root: string }) =>
  (tree: Root, file: { path?: string }) => {
    const at = tree.children.findIndex((node) => node.type === 'code' && node.lang === 'glossary');
    if (at < 0) return;
    const fence = tree.children[at];
    if (fence.type !== 'code') return;
    const tables = tablesIn(root);
    const order = idsOf(fence.value);
    const faults = fenceFaults(tables, order);
    if (faults.length > 0) throw new Error(`${path.relative(root, file.path ?? 'a page')}: ${faults.map((f) => f.says).join('; ')}`);
    tree.children.splice(at, 1, ...glossarySections(tables, order));
  };
