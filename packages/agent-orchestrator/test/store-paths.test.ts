/**
 * One layer makes, opens, moves and removes the paths the store keeps, `src/store-files/`: over the orchestrator's `src` and the api's,
 * tests left out (`sourcesOf`), a call that hands `fs` a path the store keeps is refused outside that layer's stores (`OWN`), read off
 * each file's syntax tree, so a call oxfmt splits over lines is the same call. What did so before the layer held it is a debt counted by
 * file in `store-paths.baseline.ts`, which only shrinks. Each of `RULES` is a part of the matcher, and each is proven by a fixture that
 * only it refuses:
 *
 * - **`aliases`**: a call of a function that names a kept path (`ROOTS`) is a root, and so is a call of a name an import binds one to;
 * - **`literal`**: a `path.join` whose first name after the folder it starts from is a kept folder's (`KEPT`) is a root;
 * - **`propagation`**: a variable, or a variable assigned, whose value holds a root or a name that does is tainted, by its symbol, so a
 *   `run` declared in one function is not the `run` of another;
 * - **`returns`**: a function whose `return` holds one is tainted too, an arrow's body and a function declaration's alike;
 * - **`named`**: a name imported from `node:fs` or `node:fs/promises` is called as `fs` is, a default, a namespace or a named import;
 * - **`wrappers`**: a call of one of `record.store.ts`'s `fs` wrappers (`WRAPPERS`) hands its first argument to `fs`;
 * - **`targets`**: an `fs` call that takes two paths (`TWO_PATHS`), a copy, a move or a link, hands `fs` its second argument too.
 *
 * A path is an `fs` call's first argument, and its second under `targets`: what is written is no path, so a text that names the inbox
 * passes. Not followed: a path handed to a local function whose parameter reaches `fs`, one built by a string of its own rather than
 * `path.join`, and a path kept in a record and read back from it.
 *
 * The test reads the api's sources: `turbo.json` makes `apps/*\/src` an input of this package's tests.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SyntaxKind,
  isAsExpression,
  isBinaryExpression,
  isBlock,
  isCallExpression,
  isExpression,
  isFunctionDeclaration,
  isIdentifier,
  isImportDeclaration,
  isNamedImports,
  isNamespaceImport,
  isNonNullExpression,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isReturnStatement,
  isSatisfiesExpression,
  isShorthandPropertyAssignment,
  isSignatureDeclaration,
  isStringLiteral,
  isVariableDeclaration,
} from 'tsrs/ast';
import type { CallExpression, Expression, Identifier, Node, SignatureDeclaration, SourceFile } from 'tsrs/ast';
import type { Checker, Symbol } from 'tsrs/sync';
import { programOf } from 'test-kit/compiler';
import { scratch } from 'test-kit/scratch';
import { STORE_PATHS_BASELINE } from './store-paths.baseline.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The sources the guard reads, from the repository's root. */
const SOURCES = ['packages/agent-orchestrator/src', 'apps/api/src'];

/** The stores of the one layer that keeps the store's files. */
const OWN = ['frozen-files', 'paths', 'products', 'run-files', 'step-files', 'upload-files', 'uploads-former'].map(
  (name) => `packages/agent-orchestrator/src/store-files/${name}.store.ts`,
);

/** The functions whose call names a path the store keeps. */
const ROOTS = [
  'runsDir',
  'artifactsDir',
  'inboxDir',
  'inputsDir',
  'cardsDir',
  'workRoot',
  'runCache',
  'cloneCache',
  'frozenDir',
  'stepFilesAt',
  'uploadsDir',
  'uploadFile',
  'checkCloseout',
  'checkOutputFile',
];

/** The folders under the store's root that hold what it keeps. */
const KEPT = ['runs', 'worktrees', 'checks', 'caches', 'clones', 'frozen', 'files', 'inbox'];

/** The modules whose calls are `fs`'s. */
const FS_MODULES = ['node:fs', 'node:fs/promises', 'fs', 'fs/promises'];

/** `record.store.ts`'s wrappers of `fs`: each hands its first argument to `fs`. */
const WRAPPERS = ['lstatOf', 'isDirectory', 'fileNames', 'filesUnder', 'foldersIn', 'statUnder'];

/** The `fs` calls whose second argument is a path too. */
const TWO_PATHS = ['copyFile', 'cp', 'rename', 'link', 'symlink'].flatMap((name) => [name, `${name}Sync`]);

type Rule = 'aliases' | 'literal' | 'propagation' | 'returns' | 'named' | 'wrappers' | 'targets';

/** The parts of the matcher, each of which a fixture proves. */
const RULES: readonly Rule[] = ['aliases', 'literal', 'propagation', 'returns', 'named', 'wrappers', 'targets'];

/** `node` without the parentheses, `as`, `satisfies` and `!` around it. */
function unwrapped(node: Expression) {
  let at = node;
  while (isParenthesizedExpression(at) || isAsExpression(at) || isSatisfiesExpression(at) || isNonNullExpression(at)) at = at.expression;
  return at satisfies Expression;
}

/** The identifier a callee is rooted in: `fs` of `fs.promises.stat`, `list` of `list`. */
function calleeRoot(call: CallExpression) {
  let at = unwrapped(call.expression);
  while (isPropertyAccessExpression(at)) at = unwrapped(at.expression);
  return (isIdentifier(at) ? at : undefined) satisfies Identifier | undefined;
}

/** What a file's imports bind: the names of the store's roots, and each name bound to `fs` with the function it names, if one. */
type Bindings = { roots: ReadonlySet<string>; fsNames: ReadonlyMap<string, string | undefined> };

/** The bindings of a file's imports, each kind of `fs` import under `named` but the default and the namespace, which are `fs` itself. */
function bindingsOf(source: SourceFile, rules: readonly Rule[]) {
  const roots = new Set(ROOTS);
  const fsNames = new Map<string, string | undefined>();
  for (const statement of source.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) continue;
    const clause = statement.importClause;
    const bindings = clause?.namedBindings;
    const fromFs = FS_MODULES.includes(statement.moduleSpecifier.text);
    if (fromFs && clause?.name) fsNames.set(clause.name.text, undefined);
    if (fromFs && bindings && isNamespaceImport(bindings)) fsNames.set(bindings.name.text, undefined);
    if (!bindings || !isNamedImports(bindings)) continue;
    for (const element of bindings.elements) {
      const imported = (element.propertyName ?? element.name).text;
      if (fromFs && rules.includes('named')) fsNames.set(element.name.text, imported);
      if (ROOTS.includes(imported) && rules.includes('aliases')) roots.add(element.name.text);
    }
  }
  return { roots, fsNames } satisfies Bindings;
}

/** The expressions a function returns: an arrow's expression body, else each `return`'s, a nested function's left out. */
function returnsOf(fn: SignatureDeclaration) {
  const body = 'body' in fn ? (fn.body as Node | undefined) : undefined;
  if (!body) return [] satisfies Expression[];
  if (!isBlock(body)) return (isExpression(body) ? [body] : []) satisfies Expression[];
  const out: Expression[] = [];
  const visit = (node: Node) => {
    if (isSignatureDeclaration(node)) return;
    if (isReturnStatement(node) && node.expression) out.push(node.expression);
    node.forEachChild(visit);
  };
  body.forEachChild(visit);
  return out satisfies Expression[];
}

/** Whether `call` is a `path.join` whose first name after the folder it starts from is a kept folder's. */
function isKeptJoin(call: CallExpression) {
  const callee = unwrapped(call.expression);
  const name = call.arguments[1];
  return (
    isPropertyAccessExpression(callee) &&
    callee.name.text === 'join' &&
    name !== undefined &&
    isStringLiteral(name) &&
    KEPT.includes(name.text)
  );
}

type Site = { line: number; callee: string };

/** Each call of `source` that hands `fs` a path the store keeps, by its line and its callee, under `rules`. */
function sitesIn(source: SourceFile, checker: Checker, rules: readonly Rule[]) {
  const { roots, fsNames } = bindingsOf(source, rules);
  const tainted = new Set<number>();
  const symbolOf = (id: Identifier) =>
    (isShorthandPropertyAssignment(id.parent)
      ? checker.getShorthandAssignmentValueSymbol(id.parent)
      : checker.getSymbolAtLocation(id)) satisfies Symbol | undefined;
  const isRoot = (call: CallExpression) => {
    const callee = unwrapped(call.expression);
    return (isIdentifier(callee) && roots.has(callee.text)) || (rules.includes('literal') && isKeptJoin(call));
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const holds = (node: Node): boolean => {
    if (isCallExpression(node) && isRoot(node)) return true;
    if (isIdentifier(node)) {
      const symbol = symbolOf(node);
      return symbol !== undefined && tainted.has(symbol.id);
    }
    if (isSignatureDeclaration(node)) return rules.includes('returns') && returnsOf(node).some(holds);
    return node.forEachChild((child) => holds(child) || undefined) ?? false;
  };
  const seeds: Array<{ name: Identifier; value: () => Node[] }> = [];
  const collect = (node: Node) => {
    if (isVariableDeclaration(node) && isIdentifier(node.name) && node.initializer) {
      const init = node.initializer;
      seeds.push({ name: node.name, value: () => [init] });
    }
    if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.EqualsToken && isIdentifier(node.left)) {
      const right = node.right;
      seeds.push({ name: node.left, value: () => [right] });
    }
    if (isFunctionDeclaration(node) && node.name) seeds.push({ name: node.name, value: () => [node] });
    node.forEachChild(collect);
  };
  collect(source);
  for (let grew = rules.includes('propagation') || rules.includes('returns'); grew;) {
    grew = false;
    for (const seed of seeds) {
      const symbol = symbolOf(seed.name);
      if (!symbol || tainted.has(symbol.id)) continue;
      const isFunction = seed.value().some((v) => isSignatureDeclaration(unwrappedNode(v)));
      if (!rules.includes(isFunction ? 'returns' : 'propagation')) continue;
      if (seed.value().some(holds)) {
        tainted.add(symbol.id);
        grew = true;
      }
    }
  }
  const sites: Site[] = [];
  const visit = (node: Node) => {
    if (isCallExpression(node)) {
      const paths = pathArguments(node, fsNames, rules);
      if (paths.some(holds))
        sites.push({
          line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
          callee: node.expression.getText(source).replace(/\s+/g, ''),
        });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return sites satisfies Site[];
}

/** `node` unwrapped when it is an expression. */
const unwrappedNode = (node: Node) => (isExpression(node) ? unwrapped(node) : node) satisfies Node;

/** The arguments a call hands `fs` as paths: none for a call that is no `fs` call nor a wrapper's. */
function pathArguments(call: CallExpression, fsNames: Bindings['fsNames'], rules: readonly Rule[]) {
  const root = calleeRoot(call);
  const callee = unwrapped(call.expression);
  const [first, second] = call.arguments;
  if (!first) return [] satisfies Expression[];
  if (root && fsNames.has(root.text)) {
    const name = isPropertyAccessExpression(callee) ? callee.name.text : fsNames.get(root.text);
    return (
      rules.includes('targets') && name !== undefined && TWO_PATHS.includes(name) && second ? [first, second] : [first]
    ) satisfies Expression[];
  }
  if (rules.includes('wrappers') && isIdentifier(callee) && WRAPPERS.includes(callee.text)) return [first] satisfies Expression[];
  return [] satisfies Expression[];
}

/**
 * One program over `texts`, written under a scratch folder, each file alone: no import resolved and no library read, so a symbol is
 * the file's own.
 */
function programFrom(texts: ReadonlyMap<string, string>) {
  const base = scratch('wf-store-paths-');
  const roots = [...texts].map(([file, text]) => {
    const at = path.join(base, file);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
    return [file, at] as const;
  });
  const { program, checker } = programOf(
    roots.map(([, at]) => at),
    { noResolve: true, noLib: true, types: [], allowImportingTsExtensions: true, noEmit: true },
  );
  const sources = new Map(roots.map(([file, at]) => [file, program.getSourceFile(at)!]));
  return { sources, checker, program } satisfies { sources: Map<string, SourceFile>; checker: Checker; program: unknown };
}

const FIX =
  'add what it needs to a store of src/store-files/ (paths.store.ts) and call that: a count of test/store-paths.baseline.ts never grows';

/** Each file of `texts` outside the layer that hands `fs` a path the store keeps, and where, under `rules`. */
function sitesOf(texts: ReadonlyMap<string, string>, rules: readonly Rule[] = RULES) {
  const { sources, checker, program } = programFrom(texts);
  try {
    return new Map(
      [...sources]
        .filter(([file]) => !OWN.includes(file))
        .map(([file, source]) => [file, sitesIn(source, checker, rules)] as const)
        .filter(([, sites]) => sites.length > 0),
    );
  } finally {
    program.dispose();
  }
}

/** What `texts` break of the rule, counted against `baseline`, each a sentence naming the file, where and the fix. */
function breaks(
  texts: ReadonlyMap<string, string>,
  baseline: Readonly<Record<string, { readonly sites: number }>> = {},
  rules: readonly Rule[] = RULES,
) {
  const found = sitesOf(texts, rules);
  return [...new Set([...found.keys(), ...Object.keys(baseline)])].sort().flatMap((file) => {
    const sites = found.get(file) ?? [];
    const owed = baseline[file]?.sites ?? 0;
    if (sites.length > owed)
      return [
        `${file} hands fs a path the store keeps at ${sites.map((s) => `${s.line} (${s.callee})`).join(', ')}, and may ${owed} times: ${FIX}`,
      ];
    return sites.length < owed ? [`${file} is down to ${sites.length} from ${owed}: lower its count in test/store-paths.baseline.ts`] : [];
  }) satisfies string[];
}

/** Whether a file of a `src` is left out: a test, beside its code or in a `test` folder. */
const isTest = (file: string) => /\.test\.tsx?$/.test(file) || file.split('/').includes('test');

/** Every `.ts` under each of `SOURCES` in `root`, by its path from `root`, but the tests. */
function sourcesOf(root: string) {
  return SOURCES.filter((src) => fs.existsSync(path.join(root, src)))
    .flatMap((src) =>
      fs.readdirSync(path.join(root, src), { recursive: true, encoding: 'utf8' }).map((f) => `${src}/${f.split(path.sep).join('/')}`),
    )
    .filter((f) => /\.tsx?$/.test(f) && !isTest(f))
    .sort() satisfies string[];
}

const AT = 'packages/agent-orchestrator/src/new/new.verb.ts';

const one = (text: string, file = AT) => new Map([[file, text]]) satisfies Map<string, string>;

const HEAD =
  "import fs from 'node:fs';\nimport path from 'node:path';\nimport { inboxDir, runsDir } from '../store-files/paths.store.ts';\n";

/** The fixtures the matcher refuses with no rule but its `ROOTS` and `FS_MODULES`'s default import. */
const PLAIN = [
  `${HEAD}fs.readdirSync(runsDir());\n`,
  `${HEAD}export const card = (x: string) => fs.readFileSync(path.join(inboxDir(), x), 'utf8');\n`,
];

/** The fixtures each rule alone refuses: each is one site with every rule on, and none with its rule taken out. */
const FIXTURES: Readonly<Record<Rule, readonly string[]>> = {
  aliases: [
    "import fs from 'node:fs';\nimport { runsDir as runs } from '../record/record.store.ts';\nfs.readdirSync(runs());\n",
    "import fs from 'node:fs';\nimport { inboxDir as cards } from '../store-files/paths.store.ts';\nfs.rmSync(cards(), { recursive: true });\n",
  ],
  literal: [
    `import fs from 'node:fs';\nimport path from 'node:path';\nfs.rmSync(path.join(home, 'worktrees', id), { recursive: true });\n`,
  ],
  propagation: [
    `${HEAD}export function gone(id: string) {\n  const at = path.join(\n    runsDir(),\n    id,\n  );\n  fs.rmSync(at, { force: true });\n}\n`,
    `${HEAD}export function seen(id: string) {\n  const dir = path.join(runsDir(), id);\n  const file = path.join(dir, 'x');\n  return fs.statSync(file);\n}\n`,
    `${HEAD}export function later(id: string) {\n  let at = '';\n  at = path.join(inboxDir(), id);\n  fs.rmSync(at);\n}\n`,
  ],
  returns: [
    `${HEAD}const dirOf = (id: string) => path.join(runsDir(), id);\nexport const make = (id: string) => fs.mkdirSync(dirOf(id));\n`,
    `${HEAD}function dirOf(id: string) {\n  return path.join(inboxDir(), id);\n}\nexport const has = (id: string) => fs.existsSync(dirOf(id));\n`,
  ],
  named: [
    "import { readdirSync as list } from 'node:fs';\nimport { runsDir } from '../record/record.store.ts';\nlist(runsDir());\n",
    "import { rmSync } from 'node:fs';\nimport { inboxDir } from '../store-files/paths.store.ts';\nrmSync(inboxDir());\n",
  ],
  wrappers: [
    "import path from 'node:path';\nimport { lstatOf, runsDir } from '../record/record.store.ts';\nlstatOf(path.join(runsDir(), id, 'artifacts'));\n",
    "import { filesUnder, inputsDir } from '../record/record.store.ts';\nfilesUnder(inputsDir(home, run));\n",
    "import { foldersIn, runsDir } from '../record/record.store.ts';\nfoldersIn(runsDir(home));\n",
    "import { inputsDir, statUnder } from '../record/record.store.ts';\nstatUnder(inputsDir(home, run), 'notes.md');\n",
  ],
  targets: [
    `${HEAD}fs.copyFileSync(given, path.join(runsDir(), id, 'inputs', 'notes.md'), fs.constants.COPYFILE_EXCL);\n`,
    "import fsp from 'node:fs/promises';\nimport { inboxDir } from '../store-files/paths.store.ts';\nawait fsp.rename(draft, inboxDir());\n",
  ],
};

/** Texts that name the store's folders and hand `fs` none of them: each passes. */
const PASSING = [
  `${HEAD}throw new Error(\`no run under \${runsDir()}\`);\n`,
  `${HEAD}fs.writeFileSync(file, \`the inbox is \${inboxDir()}\`);\n`,
  `${HEAD}import { workRoot } from '../store-files/paths.store.ts';\n` +
    'export function started(id: string) {\n  const run = { id, workspace: workRoot(home, id) };\n  return run;\n}\n' +
    "export function copied(run: { id: string }) {\n  fs.mkdirSync(path.join('/elsewhere', run.id));\n}\n",
  `${HEAD}import { folderPlace } from '../record/places.store.ts';\nfolderPlace(home).make(run, plan, step);\n`,
  "import fsp from 'node:fs/promises';\nimport { runsDir } from './x.ts';\nconst dir = path.join(runsDir(), id);\nawait fsp.writeFile(file, dir);\n",
  `${HEAD}fs.readdirSync(path.join('src', name, 'files'));\n`,
];

test('a fixture of each rule is one site with every rule on, over several lines too, naming its file, line and fix', () => {
  for (const fixture of [...PLAIN, ...Object.values(FIXTURES).flat()]) assert.equal(breaks(one(fixture)).length, 1, fixture);
  for (const fixture of PLAIN) assert.equal(breaks(one(fixture), {}, []).length, 1, `${fixture} with no rule`);
  assert.deepEqual([...sitesOf(one(PLAIN[0]))], [[AT, [{ line: 4, callee: 'fs.readdirSync' }]]]);
  assert.equal(sitesOf(one(FIXTURES.propagation[0])).get(AT)?.[0]?.line, 9);
});

test("texts that name the store's folders and hand fs none of them pass: a message, a content, another function's run, a place", () => {
  for (const text of PASSING) assert.deepEqual(breaks(one(text)), [], text);
});

test("the layer's own stores hand fs what the store keeps, and no file beside them does", () => {
  for (const file of OWN) assert.deepEqual(breaks(one(PLAIN[0], file)), [], file);
  assert.equal(breaks(one(PLAIN[0], 'packages/agent-orchestrator/src/store-files/products.verb.ts')).length, 1);
});

test('REFUSED: each rule does work — its fixtures are refused with it, and pass with it taken out', () => {
  for (const rule of RULES) {
    const others = RULES.filter((r) => r !== rule);
    for (const fixture of FIXTURES[rule]) {
      assert.equal(breaks(one(fixture)).length, 1, `${fixture} is refused with every rule on`);
      assert.deepEqual(breaks(one(fixture), {}, others), [], `${fixture} passes without ${rule}`);
    }
  }
});

test('REFUSED: a file over its count, one under it, and one its count still names that is clean or gone', () => {
  const twice = one(`${PLAIN[0]}fs.rmSync(runsDir());\n`);
  assert.deepEqual(breaks(twice, { [AT]: { sites: 2 } }), []);
  for (const sites of [1, 3]) assert.equal(breaks(twice, { [AT]: { sites } }).length, 1, `counted ${sites}`);
  assert.equal(breaks(one('export {};\n'), { [AT]: { sites: 1 } }).length, 1);
  assert.equal(breaks(new Map(), { [AT]: { sites: 1 } }).length, 1);
});

test('REFUSED: a function seed is tainted by its returns alone', () => {
  for (const fixture of FIXTURES.returns) assert.equal(breaks(one(fixture), {}, ['returns']).length, 1, fixture);
});

test("the scan reads the orchestrator's and the api's src, and no test nor file outside them", () => {
  const root = scratch('store-paths-');
  const files = [
    'packages/agent-orchestrator/src/a.ts',
    'packages/agent-orchestrator/src/a.test.ts',
    'packages/agent-orchestrator/test/t.ts',
    'packages/agent-runtime/src/r.ts',
    'apps/api/src/b.ts',
    'apps/api/src/test/c.ts',
    'apps/web/src/w.ts',
  ];
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), '');
  }
  assert.deepEqual(sourcesOf(root), ['apps/api/src/b.ts', 'packages/agent-orchestrator/src/a.ts']);
});

test("no file of the orchestrator's or the api's src outside the layer hands fs a path the store keeps, but the debt counted", () => {
  const files = sourcesOf(ROOT);
  for (const file of [...OWN, 'packages/agent-orchestrator/src/forget/forget.verb.ts', 'apps/api/src/app.ts'])
    assert.ok(files.includes(file), `the scan reads ${file}, and a misrooted scan passes for nothing`);
  assert.deepEqual(breaks(new Map(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')])), STORE_PATHS_BASELINE), []);
});
