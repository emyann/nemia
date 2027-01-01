/**
 * One layer makes, opens, moves and removes the paths the store keeps, `src/store-files/`: over the orchestrator's `src` and the api's,
 * tests left out (`sourcesOf`), a call that hands `fs` a path the store keeps is refused outside that layer's stores (`OWN`), read off
 * each file's syntax tree, so a call oxfmt splits over lines is the same call. No file is excepted. Each of `RULES` is a part of the
 * matcher, and each is proven by a fixture that only it refuses:
 *
 * - **`aliases`**: a call of a function that names a kept path (`ROOTS`) is a root, and so is a call of a name an import binds one to;
 * - **`literal`**: a `path.join` whose first name after the folder it starts from is a kept folder's (`KEPT`) is a root;
 * - **`propagation`**: a variable, or a variable assigned, whose value holds a root or a name that does is tainted, by its symbol, so a
 *   `run` declared in one function is not the `run` of another;
 * - **`returns`**: a function whose `return` holds one is tainted too, an arrow's body and a function declaration's alike;
 * - **`named`**: a name imported from `node:fs` or `node:fs/promises` is called as `fs` is, a default, a namespace or a named import;
 * - **`reads`**: the package's counted reads (`fileReads`) are called as `fs` is;
 * - **`wrappers`**: a call of one of `record.store.ts`'s `fs` wrappers (`WRAPPERS`) hands its first argument to `fs`;
 * - **`targets`**: an `fs` call that takes two paths (`TWO_PATHS`), a copy, a move or a link, hands `fs` its second argument too;
 * - **`parameters`**: a parameter of a function of the file is tainted where a call of that function by its name in the file gives it one,
 *   or where its default is one: a function declared, held by a variable, or handed to the call a variable holds (`Effect.fn`), its
 *   parameter destructured or a rest among them;
 * - **`destructured`**: each name a variable is destructured by is tainted where what it takes apart holds one, and so is a name whose
 *   default in a pattern, a parameter's too, is one;
 * - **`loops`**: each name a `for…of` declares is tainted where what it goes over holds one;
 * - **`callbacks`**: the parameter a list's method (`GIVEN_BY`), or `Effect.forEach`, gives an element to is tainted where the list holds
 *   one, and the one `reduce` carries where what it starts from does: a function written there, or one of the file named there;
 * - **`held`**: a call of a function an object holds, a property's or a method, is a kept path where that function answers one: on the
 *   object itself, a name of it, an object around it, a parameter given it or what a call handed it answers, all in the file. That function
 *   is written there or is one of `ROOTS` by its name; called by a key that is no literal, any the object holds may be the one.
 *
 * What holds a path is what is one or may answer one: the condition of a `?:` is neither, nor is an object for a function it holds, nor
 * that function named and not called, so a door made of functions that read the inbox is no path of the inbox.
 *
 * A file whose text names none of `ROOTS` and no folder of `KEPT` in quotes is not parsed: nothing else begins a path here.
 *
 * A path is an `fs` call's first argument, and its second under `targets`: what is written is no path, so a text that names the inbox
 * passes. Not followed: a path that reaches `fs` through the callback of any other call (`Effect.map`, `then`), a function of another
 * file that is not one of `ROOTS`, one an object of another file holds among them, a parameter of a function an object holds, a function
 * an object holds that is named and called later, one built by a string of its own rather than `path.join`, and a path kept in a record
 * and read back from it. What still reaches a kept path so is named in
 * `docs/architecture.md`, *The store's files are one layer's*.
 *
 * The test reads the api's sources: `turbo.json` makes `apps/*\/src` an input of this package's tests.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SyntaxKind,
  isArrayLiteralExpression,
  isAsExpression,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isCallExpression,
  isConditionalExpression,
  isElementAccessExpression,
  isExpression,
  isForOfStatement,
  isFunctionDeclaration,
  isIdentifier,
  isImportDeclaration,
  isMethodDeclaration,
  isNamedImports,
  isNamespaceImport,
  isNonNullExpression,
  isOmittedExpression,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isReturnStatement,
  isSatisfiesExpression,
  isShorthandPropertyAssignment,
  isSignatureDeclaration,
  isSpreadAssignment,
  isSpreadElement,
  isStringLiteral,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
} from 'tsrs/ast';
import type { BindingName, CallExpression, Expression, Identifier, Node, SignatureDeclaration, SourceFile } from 'tsrs/ast';
import type { Checker, Symbol } from 'tsrs/sync';
import { programOf } from 'test-kit/compiler';
import { scratch } from 'test-kit/scratch';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');

/** The sources the guard reads, from the repository's root. */
const SOURCES = ['packages/agent-orchestrator/src', 'apps/api/src'];

/** The stores of the one layer that keeps the store's files which touch them: a store of rows alone is held as any other file is. */
const OWN = ['frozen-files', 'paths', 'run-files', 'step-files', 'upload-files', 'imported-folder'].map(
  (name) => `packages/agent-orchestrator/src/store-files/${name}.store.ts`,
);

/** The functions of the layer whose call answers a path the store keeps, each held here by its own test (`pathFunctionsOf`). */
const ROOTS = [
  'artifactFiles',
  'artifactsDir',
  'bytesAt',
  'cardsDir',
  'checkCloseout',
  'checkCloseoutWritten',
  'checkOutputFile',
  'checkOutputWritten',
  'cloneCache',
  'cloneCacheMade',
  'filesAt',
  'formerHomeOf',
  'formerHomeReal',
  'frozenDir',
  'frozenReal',
  'frozenSkillAt',
  'handedFolders',
  'homeSkillAt',
  'importedRoot',
  'inboxDir',
  'inboxMarkdown',
  'inboxReal',
  'inputsDir',
  'keepBeside',
  'keptBeside',
  'runCache',
  'runCacheMade',
  'runHomeAt',
  'runHomeReal',
  'runWorktreesReal',
  'runsDir',
  'runsReal',
  'stepFilesAt',
  'stepFilesMade',
  'uploadFile',
  'uploadsDir',
  'workFolderMade',
  'workFoldersOf',
  'workRoot',
  'worktreesInstalled',
  'worktreesReal',
];

/** The folders under the store's root that hold what it keeps. */
const KEPT = ['runs', 'worktrees', 'checks', 'caches', 'clones', 'frozen', 'files', 'inbox'];

/** The modules whose calls are `fs`'s. */
const FS_MODULES = ['node:fs', 'node:fs/promises', 'fs', 'fs/promises'];

/** `record.store.ts`'s wrappers of `fs`: each hands its first argument to `fs`. */
const WRAPPERS = ['lstatOf', 'isDirectory', 'fileNames', 'statUnder'];

/** The `fs` calls whose second argument is a path too. */
const TWO_PATHS = ['copyFile', 'cp', 'rename', 'link', 'symlink'].flatMap((name) => [name, `${name}Sync`]);

type Rule =
  | 'aliases'
  | 'literal'
  | 'propagation'
  | 'returns'
  | 'named'
  | 'reads'
  | 'wrappers'
  | 'targets'
  | 'parameters'
  | 'destructured'
  | 'loops'
  | 'callbacks'
  | 'held';

/** The parts of the matcher, each of which a fixture proves. */
const RULES: readonly Rule[] = [
  'aliases',
  'literal',
  'propagation',
  'returns',
  'named',
  'reads',
  'wrappers',
  'targets',
  'parameters',
  'destructured',
  'loops',
  'callbacks',
  'held',
];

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
      if (imported === 'fileReads' && rules.includes('reads')) fsNames.set(element.name.text, undefined);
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

/** The name of a function an object holds under a key that is computed, or asked for by one: it may be any. */
const ANY = '*';

/** The name an object's property or method has: `ANY` for a computed one. */
const heldName = ({ name }: { readonly name: Node }) => (isIdentifier(name) || isStringLiteral(name) ? name.text : ANY);

/** A function an object holds, as a property's value or a method, with the name it is held by: none for another node. */
function heldFunctionOf(node: Node) {
  const fn = isMethodDeclaration(node) ? node : isPropertyAssignment(node) ? unwrappedNode(node.initializer) : undefined;
  if (!fn || !isSignatureDeclaration(fn) || !(isMethodDeclaration(node) || isPropertyAssignment(node))) return undefined;
  return { fn, name: heldName(node) };
}

/** What a call asks of an object: the object, and the name of the function it calls on it, `ANY` for a key that is no literal. */
function askedOf(call: CallExpression) {
  const callee = unwrapped(call.expression);
  if (isPropertyAccessExpression(callee)) return { holder: callee.expression, name: callee.name.text };
  if (!isElementAccessExpression(callee)) return undefined;
  const key = callee.argumentExpression;
  return { holder: callee.expression, name: isStringLiteral(key) ? key.text : ANY };
}

/** The names a parameter or a variable binds: its own, or each of the pattern it is destructured by. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function namesBound(name: BindingName): Identifier[] {
  if (isIdentifier(name)) return [name];
  return [...name.elements].flatMap((element) => (isOmittedExpression(element) || !element.name ? [] : namesBound(element.name)));
}

/** The function a variable's value is, or the call it holds is handed, as in `Effect.fn('name')(function* () {})`: none for another. */
function functionOf(value: Node) {
  const at = unwrappedNode(value);
  if (isSignatureDeclaration(at)) return at;
  return (isCallExpression(at) ? at.arguments.map(unwrappedNode).find(isSignatureDeclaration) : undefined) satisfies
    | SignatureDeclaration
    | undefined;
}

/** What each name a parameter of `fn` binds is given: its default, and the arguments of `calls`, every one from its place for a rest. */
const givenTo = (fn: SignatureDeclaration, calls: readonly CallExpression[]) =>
  fn.parameters.flatMap((parameter, i) =>
    namesBound(parameter.name).map((name) => ({
      name,
      value: () => [
        ...(parameter.initializer ? [parameter.initializer] : []),
        ...calls.flatMap((call) => [...call.arguments].slice(i, parameter.dotDotDotToken ? undefined : i + 1)),
      ],
    })),
  );

/** A name, and what may give it its value. */
type Seed = { name: Identifier; value: () => Node[] };

/** Each method of a list that calls its callback, by the places of the parameters it gives an element to. */
const GIVEN_BY = new Map<string, readonly number[]>([
  ...['map', 'flatMap', 'filter', 'forEach', 'some', 'every', 'find', 'findIndex', 'findLast', 'findLastIndex'].map(
    (name) => [name, [0]] as const,
  ),
  ...['reduce', 'reduceRight'].map((name) => [name, [1]] as const),
  ...['sort', 'toSorted'].map((name) => [name, [0, 1]] as const),
]);

/** The names a pattern or a loop at `node` declares, each with what gives it its value, under `rules`. */
function seedsDeclared(node: Node, rules: readonly Rule[]) {
  const from = (name: BindingName, value: Node) => namesBound(name).map((id) => ({ name: id, value: () => [value] }));
  if (rules.includes('destructured') && isVariableDeclaration(node) && !isIdentifier(node.name) && node.initializer)
    return from(node.name, node.initializer) satisfies Seed[];
  if (rules.includes('destructured') && isBindingElement(node) && node.name && node.initializer)
    return from(node.name, node.initializer) satisfies Seed[];
  if (rules.includes('loops') && isForOfStatement(node) && isVariableDeclarationList(node.initializer))
    return node.initializer.declarations.flatMap((one) => from(one.name, node.expression)) satisfies Seed[];
  return [] satisfies Seed[];
}

/**
 * The names the callback of `node` binds, where it is a call of a list's method or of `Effect.forEach`, each with the list it is given an
 * element of, or what a `reduce` starts from. `named` answers the file's function a name is.
 */
function seedsGiven(node: Node, named: (id: Identifier) => SignatureDeclaration | undefined) {
  const callee = isCallExpression(node) ? unwrapped(node.expression) : undefined;
  if (!isCallExpression(node) || !callee || !isPropertyAccessExpression(callee)) return [] satisfies Seed[];
  const holder = unwrapped(callee.expression);
  const ofEffect = isIdentifier(holder) && holder.text === 'Effect';
  const places = ofEffect && callee.name.text !== 'forEach' ? undefined : GIVEN_BY.get(callee.name.text);
  const [list, back, start] = ofEffect ? [node.arguments[0], node.arguments[1]] : [holder, node.arguments[0], node.arguments[1]];
  if (!places || !list || !back) return [] satisfies Seed[];
  const at = unwrapped(back);
  const fn = isIdentifier(at) ? named(at) : functionOf(at);
  const given = (place: number, value: Node) => {
    const parameter = fn?.parameters[place];
    return parameter ? namesBound(parameter.name).map((name) => ({ name, value: () => [value] })) : [];
  };
  const carried = callee.name.text.startsWith('reduce') && start ? given(0, start) : [];
  return [...places.flatMap((place) => given(place, list)), ...carried] satisfies Seed[];
}

type Site = { line: number; callee: string };

/** Each call of `source` that hands `fs` a path the store keeps, by its line and its callee, under `rules`. */
function sitesIn(source: SourceFile, checker: Checker, rules: readonly Rule[]) {
  const { roots, fsNames } = bindingsOf(source, rules);
  const tainted = new Set<number>();
  const doors = new Map<number, ReadonlySet<string>>();
  const symbols = new Map<Identifier, Symbol | undefined>();
  const symbolOf = (id: Identifier) => {
    if (!symbols.has(id))
      symbols.set(
        id,
        isShorthandPropertyAssignment(id.parent) ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id),
      );
    return symbols.get(id);
  };
  const isRoot = (call: CallExpression) => {
    const callee = unwrapped(call.expression);
    return (isIdentifier(callee) && roots.has(callee.text)) || (rules.includes('literal') && isKeptJoin(call));
  };
  const rootHeldAt = (node: Node) => {
    if (!isPropertyAssignment(node) && !isShorthandPropertyAssignment(node)) return undefined;
    const value = isPropertyAssignment(node) ? unwrapped(node.initializer) : node.name;
    return isIdentifier(value) && roots.has(value.text) ? heldName(node) : undefined;
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const doorsIn = (node: Node): string[] => {
    if (isIdentifier(node)) return [...(doors.get(symbolOf(node)?.id ?? -1) ?? [])];
    const held = heldFunctionOf(node);
    if (held) return returnsOf(held.fn).some(holds) ? [held.name] : [];
    const root = rootHeldAt(node);
    if (root !== undefined) return [root];
    if (isConditionalExpression(node)) return [...doorsIn(node.whenTrue), ...doorsIn(node.whenFalse)];
    if (isSignatureDeclaration(node)) return returnsOf(node).flatMap(doorsIn);
    const names: string[] = [];
    node.forEachChild((child) => {
      names.push(...doorsIn(child));
    });
    return names;
  };
  const answersHeld = (call: CallExpression) => {
    const asked = rules.includes('held') ? askedOf(call) : undefined;
    const names = asked ? doorsIn(asked.holder) : [];
    return asked !== undefined && (asked.name === ANY ? names.length > 0 : names.includes(asked.name) || names.includes(ANY));
  };
  // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
  const holds = (node: Node): boolean => {
    if (isCallExpression(node) && (isRoot(node) || answersHeld(node))) return true;
    if (isIdentifier(node)) {
      const symbol = symbolOf(node);
      return symbol !== undefined && tainted.has(symbol.id);
    }
    if (heldFunctionOf(node)) return false;
    if (isConditionalExpression(node)) return holds(node.whenTrue) || holds(node.whenFalse);
    if (isSignatureDeclaration(node)) return rules.includes('returns') && returnsOf(node).some(holds);
    return node.forEachChild((child) => holds(child) || undefined) ?? false;
  };
  const seeds: Seed[] = [];
  const given: Seed[] = [];
  const functions = new Map<number, SignatureDeclaration>();
  const calls = new Map<number, CallExpression[]>();
  const called = (node: Node) => {
    const callee = isCallExpression(node) ? unwrapped(node.expression) : undefined;
    const symbol = callee && isIdentifier(callee) ? symbolOf(callee) : undefined;
    if (symbol && isCallExpression(node)) calls.set(symbol.id, [...(calls.get(symbol.id) ?? []), node]);
    const named =
      (isVariableDeclaration(node) || isFunctionDeclaration(node)) && node.name && isIdentifier(node.name) ? node.name : undefined;
    const value = isVariableDeclaration(node) ? node.initializer : node;
    const fn = named && value ? functionOf(value) : undefined;
    const own = named && fn ? symbolOf(named) : undefined;
    if (own && fn) functions.set(own.id, fn);
    node.forEachChild(called);
  };
  const functionNamed = (id: Identifier) => functions.get(symbolOf(id)?.id ?? -1);
  const collect = (node: Node) => {
    given.push(...seedsDeclared(node, rules));
    if (rules.includes('callbacks')) given.push(...seedsGiven(node, functionNamed));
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
  called(source);
  collect(source);
  if (rules.includes('parameters')) given.push(...[...functions].flatMap(([id, fn]) => givenTo(fn, calls.get(id) ?? [])));
  const grows = ({ name, value }: Seed) => {
    const id = symbolOf(name)?.id;
    if (id === undefined) return false;
    const had = doors.get(id)?.size ?? 0;
    const now = rules.includes('held') ? new Set([...(doors.get(id) ?? []), ...value().flatMap(doorsIn)]) : new Set<string>();
    if (now.size > had) doors.set(id, now);
    const isNew = !tainted.has(id) && value().some(holds);
    if (isNew) tainted.add(id);
    return isNew || now.size > had;
  };
  const isFollowed = ({ value }: Seed) =>
    rules.includes(value().some((v) => isSignatureDeclaration(unwrappedNode(v))) ? 'returns' : 'propagation');
  const followed = [...given, ...seeds.filter(isFollowed)];
  while (followed.filter(grows).length > 0);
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

const FIX = 'add what it needs to a store of src/store-files/ and call that';

/** What a text a kept path begins in has: a name of `ROOTS`, or a folder of `KEPT` in quotes. */
const NAMES_KEPT = new RegExp(`\\b(?:${ROOTS.join('|')})\\b|['"](?:${KEPT.join('|')})['"]`);

/** Each file of `texts` outside the layer that hands `fs` a path the store keeps, and where, under `rules`. */
function sitesOf(texts: ReadonlyMap<string, string>, rules: readonly Rule[] = RULES) {
  const { sources, checker, program } = programFrom(new Map([...texts].filter(([, text]) => NAMES_KEPT.test(text))));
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

/** What `texts` break of the rule, each a sentence naming the file, where and the fix. */
const breaks = (texts: ReadonlyMap<string, string>, rules: readonly Rule[] = RULES) =>
  [...sitesOf(texts, rules)].map(
    ([file, sites]) => `${file} hands fs a path the store keeps at ${sites.map((s) => `${s.line} (${s.callee})`).join(', ')}: ${FIX}`,
  );

/** The calls of a list whose answer is what the list holds, or what their callback answers. */
const OVER_A_LIST = ['map', 'flatMap', 'filter', 'find'];

/** Each exported function of `texts` that answers a path the store keeps, or a list or an object of them: what `ROOTS` names. */
function pathFunctionsOf(texts: ReadonlyMap<string, string>) {
  const { sources, checker, program } = programFrom(texts);
  const found = new Set<string>();
  const known = new Set(ROOTS);
  const readIn = (source: SourceFile) => {
    const values = new Map<number, () => Node[]>();
    // oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
    const answers = (node: Node, seen: readonly Node[] = []): boolean => {
      const at = unwrappedNode(node);
      if (seen.includes(at)) return false;
      const of = (next: Node) => answers(next, [...seen, at]);
      if (isIdentifier(at) || isShorthandPropertyAssignment(at)) {
        const symbol = isIdentifier(at) ? checker.getSymbolAtLocation(at) : checker.getShorthandAssignmentValueSymbol(at);
        return (
          values
            .get(symbol?.id ?? -1)?.()
            .some(of) ?? false
        );
      }
      if (isSignatureDeclaration(at)) return returnsOf(at).some(of);
      if (isConditionalExpression(at)) return of(at.whenTrue) || of(at.whenFalse);
      if (isCallExpression(at)) {
        const callee = unwrapped(at.expression);
        if (isKeptJoin(at)) return true;
        if (isIdentifier(callee)) return known.has(callee.text) || of(callee);
        if (!isPropertyAccessExpression(callee)) return false;
        if (callee.expression.getText(source) === 'path') return at.arguments.some(of);
        return (
          OVER_A_LIST.includes(callee.name.text) && (of(callee.expression) || (callee.name.text.endsWith('ap') && at.arguments.some(of)))
        );
      }
      const holds = isArrayLiteralExpression(at) || isObjectLiteralExpression(at) || isSpreadElement(at) || isSpreadAssignment(at);
      return (holds || isPropertyAssignment(at)) && (at.forEachChild((child) => of(child) || undefined) ?? false);
    };
    const collect = (node: Node) => {
      const value = isVariableDeclaration(node) ? node.initializer : isFunctionDeclaration(node) ? node : undefined;
      const name = isVariableDeclaration(node) || isFunctionDeclaration(node) ? node.name : undefined;
      const symbol = name && isIdentifier(name) ? checker.getSymbolAtLocation(name) : undefined;
      if (value && symbol) values.set(symbol.id, () => [value]);
      node.forEachChild(collect);
    };
    collect(source);
    for (const statement of source.statements) {
      const names = isVariableStatement(statement)
        ? statement.declarationList.declarations.map((d) => ({ name: d.name, value: d.initializer }))
        : isFunctionDeclaration(statement)
          ? [{ name: statement.name, value: statement }]
          : [];
      if (!names.length || !statement.getText(source).startsWith('export ')) continue;
      for (const { name, value } of names)
        if (name && isIdentifier(name) && value && isSignatureDeclaration(unwrappedNode(value)) && answers(value)) found.add(name.text);
    }
  };
  try {
    for (const source of sources.values()) readIn(source);
  } finally {
    program.dispose();
  }
  return [...found].sort();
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

/** A breach of each kind, planted in a file outside the layer: a kept path made, listed, looked at and removed. */
const BREACHES = [
  `${HEAD}fs.mkdirSync(path.join(runsDir(home), id), { recursive: true });\n`,
  `${HEAD}fs.readdirSync(inboxDir(home));\n`,
  `${HEAD}fs.statSync(path.join(runsDir(home), id, 'inputs'));\n`,
  `${HEAD}fs.rmSync(path.join(inboxDir(home), name));\n`,
];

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
  reads: [
    "import { fileReads } from '../file-reads/file-reads.store.ts';\nimport { runCache } from '../store-files/paths.store.ts';\nfileReads.statSync(runCache(home, id));\n",
  ],
  wrappers: [
    "import path from 'node:path';\nimport { lstatOf, runsDir } from '../record/record.store.ts';\nlstatOf(path.join(runsDir(), id, 'artifacts'));\n",
    "import { isDirectory, runsDir } from '../record/record.store.ts';\nisDirectory(runsDir(home));\n",
    "import { fileNames, inputsDir } from '../record/record.store.ts';\nfileNames(inputsDir(home, run));\n",
    "import { inputsDir, statUnder } from '../record/record.store.ts';\nstatUnder(inputsDir(home, run), 'notes.md');\n",
  ],
  targets: [
    `${HEAD}fs.copyFileSync(given, path.join(runsDir(), id, 'inputs', 'notes.md'), fs.constants.COPYFILE_EXCL);\n`,
    "import fsp from 'node:fs/promises';\nimport { inboxDir } from '../store-files/paths.store.ts';\nawait fsp.rename(draft, inboxDir());\n",
  ],
  parameters: [
    `${HEAD}function gone(dir: string) {\n  fs.rmSync(dir);\n}\nexport const forgotten = (home: string) => gone(runsDir(home));\n`,
    `${HEAD}const seen = (dir: string) => fs.statSync(dir);\nconst asked = (at: string) => seen(at);\nexport const card = () => asked(inboxDir());\n`,
    `${HEAD}const gone = Effect.fn('gone')(function* (id: string, dir: string) {\n  fs.rmSync(dir);\n});\nexport const all = (id: string) => gone(id, path.join(runsDir(), id));\n`,
    `${HEAD}const gone = ({ at: dir }: { at: string }) => fs.rmSync(dir);\nexport const all = () => gone({ at: inboxDir() });\n`,
    `${HEAD}const gone = (why: string, ...dirs: string[]) => fs.rmSync(dirs[0]);\nexport const all = () => gone('over', inboxDir());\n`,
    `${HEAD}export const gone = (dir = inboxDir()) => fs.rmSync(dir);\n`,
  ],
  destructured: [
    `${HEAD}export function gone(home: string) {\n  const { at } = { at: inboxDir(home) };\n  fs.rmSync(at);\n}\n`,
    `${HEAD}const [first] = [runsDir(home)];\nfs.readdirSync(first);\n`,
    `${HEAD}export const gone = ({ dir = inboxDir() }: { dir?: string }) => fs.rmSync(dir);\n`,
  ],
  loops: [
    `${HEAD}for (const dir of [runsDir(home), '/elsewhere']) fs.rmSync(dir);\n`,
    `${HEAD}for (const [name, dir] of Object.entries({ runs: runsDir(home) })) fs.readdirSync(dir);\n`,
  ],
  callbacks: [
    `${HEAD}export const there = (ids: string[]) => ids.map((id) => path.join(runsDir(), id)).some((dir) => fs.existsSync(dir));\n`,
    `${HEAD}const gone = (dir: string) => fs.rmSync(dir);\n[inboxDir(home)].forEach(gone);\n`,
    `${HEAD}[{ at: inboxDir(home) }].forEach(({ at }) => fs.rmSync(at));\n`,
    `${HEAD}export const all = Effect.forEach([inboxDir(home)], (dir) => Effect.sync(() => fs.rmSync(dir)));\n`,
    `${HEAD}names.reduce((at, name) => {\n  fs.mkdirSync(at);\n  return name;\n}, runsDir(home));\n`,
    `${HEAD}[inboxDir(home)].sort((a, b) => fs.statSync(b).mtimeMs);\n`,
  ],
  held: [
    `${HEAD}const CARDS = { files: (home: string) => [inboxDir(home)] };\nfs.rmSync(CARDS.files(home)[0]);\n`,
    `${HEAD}const CARDS: Kind = {\n  files(home: string) {\n    const at = inboxDir(home);\n    return [at];\n  },\n};\nfs.rmSync(CARDS['files'](home)[0]);\n`,
    `${HEAD}const listed = (kind: Kind) => fs.readdirSync(kind.folder(home));\nexport const all = () => listed({ folder: (home: string) => inboxDir(home) });\n`,
    `${HEAD}const KINDS = { cards: { folder: (home: string) => inboxDir(home) } };\nconst { cards } = KINDS;\nconst at = cards.folder(home);\nfs.statSync(at);\n`,
    `${HEAD}const doorOf = (home: string) => ({ folder: () => inboxDir(home) });\nfs.rmSync(doorOf(home).folder());\n`,
    `${HEAD}const KIND = { folder: inboxDir };\nfs.rmSync(KIND.folder(home));\n`,
    `${HEAD}const KIND = { inboxDir };\nfs.rmSync(KIND.inboxDir(home));\n`,
    "import fs from 'node:fs';\nimport { inboxDir as cards } from '../store-files/paths.store.ts';\nconst KIND = { folder: cards };\nfs.rmSync(KIND.folder(home));\n",
    `${HEAD}const CARDS = { files: (home: string) => [inboxDir(home)] };\nfs.rmSync(CARDS[key](home)[0]);\n`,
    `${HEAD}const CARDS = { [key]: (home: string) => [inboxDir(home)] };\nfs.rmSync(CARDS.files(home)[0]);\n`,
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
  `${HEAD}const made = (said: string, dir: string) => fs.mkdirSync(dir);\nexport const all = (dir: string) => made(inboxDir(), dir);\n`,
  `${HEAD}const CARDS = { files: (home: string) => [inboxDir(home)] };\nfor (const card of doorOver(CARDS).entries()) fs.writeFileSync(path.join('/elsewhere', card), '');\n`,
  `${HEAD}const CARDS = {\n  files(home: string) {\n    return [inboxDir(home)];\n  },\n};\nfor (const card of doorOver(CARDS).entries()) fs.rmSync(card);\n`,
  `${HEAD}const CARDS = { files: (home: string) => [inboxDir(home)], name: 'cards' };\nconst named = nameOf(CARDS.files);\nfs.mkdirSync(path.join('/elsewhere', CARDS.name, named));\n`,
  `${HEAD}const CARDS = { files: (home: string) => [inboxDir(home)], kept: () => '/elsewhere' };\nfs.mkdirSync(CARDS.kept());\n`,
  `${HEAD}const KIND = { folder: inboxDir };\nfs.mkdirSync(path.join('/elsewhere', nameOf(KIND.folder)));\n`,
  `${HEAD}const PLACES = { kept: () => '/elsewhere' };\nfs.mkdirSync(PLACES[key]());\ntold(inboxDir());\n`,
  `${HEAD}const repo = given === inboxDir(home) ? '/one' : '/other';\nfs.statSync(repo);\n`,
  `${HEAD}for (const name of ['a', 'b']) fs.mkdirSync(path.join('/elsewhere', name));\n[inboxDir(home)].map((dir) => told(dir));\n`,
  `${HEAD}const told = (dir: string) => \`in \${dir}\`;\nconst made = (dir: string) => fs.mkdirSync(dir);\nexport const all = (at: string) => [told(inboxDir()), made(at)];\n`,
];

test('a fixture of each rule is one site with every rule on, over several lines too, naming its file, line and fix', () => {
  for (const fixture of [...PLAIN, ...Object.values(FIXTURES).flat()]) assert.equal(breaks(one(fixture)).length, 1, fixture);
  for (const fixture of PLAIN) assert.equal(breaks(one(fixture), []).length, 1, `${fixture} with no rule`);
  assert.deepEqual([...sitesOf(one(PLAIN[0]))], [[AT, [{ line: 4, callee: 'fs.readdirSync' }]]]);
  assert.equal(sitesOf(one(FIXTURES.propagation[0])).get(AT)?.[0]?.line, 9);
});

test("texts that name the store's folders and hand fs none of them pass: a message, a content, another function's run, a place", () => {
  for (const text of PASSING) assert.deepEqual(breaks(one(text)), [], text);
});

test("REFUSED: a kept path made, listed, looked at or removed, in any file of either src that is not one of the layer's stores", () => {
  for (const file of [AT, 'apps/api/src/new.ts', 'packages/agent-orchestrator/src/store-files/strays.verb.ts'])
    for (const breach of BREACHES) assert.equal(breaks(one(breach, file)).length, 1, `${file}: ${breach}`);
});

test('ROOTS names each function of the layer that answers a kept path', () => {
  const at = (file: string) => [file, fs.readFileSync(path.join(ROOT, file), 'utf8')] as const;
  const layer = sourcesOf(ROOT).filter((file) => file.startsWith('packages/agent-orchestrator/src/store-files/'));
  assert.deepEqual(
    pathFunctionsOf(new Map(layer.map(at))).filter((name) => !ROOTS.includes(name)),
    [],
  );
  const planted =
    "import path from 'node:path';\nconst dir = (h: string) => path.join(h, 'runs');\nexport const newDir = (h: string) => path.join(dir(h), 'x');\nexport const there = (h: string) => fs.existsSync(dir(h));\nexport const held = (h: string) => {\n  const at = dir(h);\n  return { at };\n};\n";
  assert.deepEqual(pathFunctionsOf(one(planted)), ['held', 'newDir']);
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
      assert.deepEqual(breaks(one(fixture), others), [], `${fixture} passes without ${rule}`);
    }
  }
});

test('REFUSED: a function seed is tainted by its returns alone', () => {
  for (const fixture of FIXTURES.returns) assert.equal(breaks(one(fixture), ['returns']).length, 1, fixture);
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

test("no file of the orchestrator's or the api's src outside the layer hands fs a path the store keeps", () => {
  const files = sourcesOf(ROOT);
  for (const file of [...OWN, 'packages/agent-orchestrator/src/forget/forget.verb.ts', 'apps/api/src/app.ts'])
    assert.ok(files.includes(file), `the scan reads ${file}, and a misrooted scan passes for nothing`);
  assert.deepEqual(breaks(new Map(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]))), []);
});
