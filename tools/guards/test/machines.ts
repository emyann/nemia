/**
 * The measure `machines.test.ts` holds: which closed state types a door reaches are registered, as what, and where the code
 * compares them. A type is registered by the `lifecycle` of its row in a context's `glossary.json` (`Lifecycle`,
 * `apps/docs/src/glossary.ts`), and is known by its set of words, not its alias: a field at the api's doors is built from a schema and
 * carries no alias, and an alias of an alias takes the inner name. Two rows with the same words share their counts, each comparison
 * counted under the row whose type is the alias the compared expression carries, else the first by name.
 *
 * - `registry` reads each row's lifecycle, refuses what is malformed, and resolves its type to its words through the checker.
 * - `unregistered` is rule (a): a closed state at a door whose words no row registers.
 * - `scan` builds one TypeScript program for each scanned workspace, from its tsconfig, and counts each comparison of a registered
 *   lifecycle with a word (`===`, `!==`, `==`, `!=`, a `case`) per type and file, outside that type's own files: rule (b). The expression
 *   is judged by its declared type (a property's or a variable's), so a narrowing before it hides nothing. It also lists each call of a
 *   machine's writer, found by symbol and never by name: rule (c).
 *
 * Run as a program it prints today's counts as the baseline holds them: `node tools/guards/test/machines.ts` from the root.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { tablesIn, type Lifecycle, type Table } from '../../../apps/docs/src/glossary.ts';
import { repositoryHits, wordsOf, type Closed } from './closed-state.ts';
import { files, ours, REPO } from 'test-kit/repo';

/** The workspaces whose code compares and writes states, by folder from the root. */
export const SCANNED = [
  'packages/agent-runtime',
  'packages/agent-orchestrator',
  'packages/objects',
  'apps/api',
  'apps/cli',
  'apps/web',
] as const;

/** The four things a closed state type is. */
export const KINDS = ['machine', 'worked-out', 'implicit', 'not-a-lifecycle'] as const;

/** A row that registers a type: where it is written, what it is, and its words, sorted. */
export type Row = { table: string; term: string; type: string; workspace: string; lifecycle: Lifecycle; words: string[] };

/** Each type's files' comparison counts: by type name, then by file from the root. */
export type Counts = Record<string, Record<string, number>>;

/** A call of a machine's writer: the machine's type, the writer, and the file that calls it. */
export type WriterCall = { type: string; writer: string; file: string };

const SHAPES = {
  machine: "{ is: 'machine', files: [...], move: '<function>', store: '<file>', writers: ['<function>'], tables: ['<name>'] }",
  'worked-out': "{ is: 'worked-out', files: [...], reader: '<function>', tables: ['<name>'] }",
  implicit: "{ is: 'implicit', files: [...] }",
  'not-a-lifecycle': "{ is: 'not-a-lifecycle', why: '<what it is instead>' }",
} as const;

const isString = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);

/** The workspace a table sits in, by path from the root: `packages/<x>` or `apps/<x>`. */
const workspaceOf = (file: string) => file.split('/').slice(0, 2).join('/');

/** Whether `file`, a path from the root, is `claimed` or under it. */
const under = (file: string, claimed: string) => file === claimed || file.startsWith(`${claimed}/`);

/** A source the guard reads: a `.ts` or `.tsx` that is no declaration, no test, outside a `test/` folder, and ours. */
const isSource = (file: string) =>
  /\.tsx?$/.test(file) && !file.endsWith('.d.ts') && !/\.test\.tsx?$/.test(file) && !file.split('/').includes('test') && ours(file);

/**
 * What is wrong with the lifecycle of one row, each as a sentence naming the fix: an unknown kind, a field its kind needs and lacks, a path
 * that is not on disk.
 * @param root The repository's root folder, from which the paths are read.
 * @param file The glossary table the row is in, by path from the root.
 * @param term The row's term.
 * @param life The row's lifecycle, as parsed.
 */
function lifecycleBreaks(root: string, file: string, term: string, life: unknown) {
  const at = `${file}'s ${term}`;
  if (!isRecord(life) || !KINDS.includes(life.is as never))
    return [`${at} has a lifecycle that is none of ${KINDS.join(', ')}: write ${KINDS.map((kind) => SHAPES[kind]).join(' or ')}`];
  const kind = life.is as (typeof KINDS)[number];
  const fix = `write it as ${SHAPES[kind]}`;
  const out: string[] = [];
  if (kind === 'not-a-lifecycle') return isString(life.why) ? out : [`${at} is no lifecycle and says not why: ${fix}`];
  if (!isStrings(life.files) || life.files.length === 0) out.push(`${at} lists no files of its own: ${fix}`);
  if (kind === 'machine') {
    if (!isString(life.move)) out.push(`${at} is a machine with no move function: ${fix}`);
    if (!isString(life.store)) out.push(`${at} is a machine with no store: ${fix}`);
    if (!Array.isArray(life.writers) || !life.writers.every(isString))
      out.push(`${at} is a machine with no list of writers, which may be empty: ${fix}`);
  }
  if (kind === 'worked-out' && !isString(life.reader)) out.push(`${at} is worked out with no reader function: ${fix}`);
  if ((kind === 'machine' || kind === 'worked-out') && !isStrings(life.tables))
    out.push(`${at} has no list of tables over its states, which may be empty: ${fix}`);
  const paths = [...(isStrings(life.files) ? life.files : []), ...(isString(life.store) ? [life.store] : [])];
  for (const claimed of paths)
    if (!fs.existsSync(path.join(root, claimed)))
      out.push(`${at} names ${claimed}, which is not on disk: correct the path from the repository's root`);
  return out;
}

/**
 * The compiler options of a workspace: its tsconfig's, where it has one, so the board's path aliases resolve; else plain ones.
 * @param root The repository's root folder.
 * @param workspace The workspace, by path from the root.
 */
function optionsOf(root: string, workspace: string) {
  const base: ts.CompilerOptions = {
    allowImportingTsExtensions: true,
    noEmit: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
  };
  const at = path.join(root, workspace, 'tsconfig.json');
  if (!fs.existsSync(at)) return base;
  const read = ts.readConfigFile(at, (file) => ts.sys.readFile(file));
  if (read.error) return base;
  return {
    ...ts.parseJsonConfigFileContent(read.config, ts.sys, path.join(root, workspace)).options,
    noEmit: true,
  } satisfies ts.CompilerOptions;
}

/**
 * The key of a set of words, which says a type whatever its alias.
 * @param words The words, sorted.
 */
export const keyOf = (words: readonly string[]) => words.join('|');

/**
 * Each row of `tables` that registers a type, with the type's words, and what is wrong with the registry: a malformed lifecycle, a row with
 * a lifecycle and no type, two rows of one type name that both register it, and a type that no source of its workspace exports as a union
 * of two or more words, each a sentence naming the fix.
 * @param root The repository's root folder.
 * @param tables Every glossary table, as `tablesIn` reads them.
 * @param listed The files git lists, by path from the root.
 */
export function registry(root: string, tables: readonly Table[], listed: readonly string[]) {
  const faults: string[] = [];
  const found: Omit<Row, 'words'>[] = [];
  for (const table of tables)
    for (const term of table.terms) {
      if (term.lifecycle === undefined) continue;
      const broken = lifecycleBreaks(root, table.file, term.term, term.lifecycle);
      if (broken.length === 0 && !term.type)
        broken.push(`${table.file}'s ${term.term} has a lifecycle and no type: name the closed type it registers`);
      faults.push(...broken);
      if (broken.length === 0 && term.type)
        found.push({ table: table.file, term: term.term, type: term.type, workspace: workspaceOf(table.file), lifecycle: term.lifecycle });
    }
  for (const type of new Set(found.map((row) => row.type))) {
    const same = found.filter((row) => row.type === type);
    if (same.length > 1)
      faults.push(
        `${type} is registered by ${same.map((row) => `${row.table}'s ${row.term}`).join(' and ')}: keep the lifecycle on one row of the type`,
      );
  }
  const rows: Row[] = [];
  for (const workspace of new Set(found.map((row) => row.workspace))) {
    const mine = found.filter((row) => row.workspace === workspace);
    const sources = listed.filter((file) => under(file, workspace) && isSource(file));
    const text = new Map(sources.map((file) => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
    const declaring = (type: string) =>
      sources.find((file) =>
        new RegExp(`export\\s+(declare\\s+)?(type|interface|const|enum)\\s+${type}\\b|export\\s*(type\\s*)?\\{[^}]*\\b${type}\\b`).test(
          text.get(file) ?? '',
        ),
      );
    const where = new Map(mine.map((row) => [row.type, declaring(row.type)]));
    const program = ts.createProgram(
      [...new Set([...where.values()].flatMap((file) => (file ? [path.join(root, file)] : [])))],
      optionsOf(root, workspace),
    );
    const checker = program.getTypeChecker();
    for (const row of mine) {
      const file = where.get(row.type);
      const source = file ? program.getSourceFile(path.join(root, file)) : undefined;
      const module = source && checker.getSymbolAtLocation(source);
      const symbol = module && checker.getExportsOfModule(module).find((exported) => exported.name === row.type);
      const target = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      const words = target && wordsOf(checker.getDeclaredTypeOfSymbol(target), checker);
      if (words) rows.push({ ...row, words });
      else
        faults.push(
          `${row.table}'s ${row.term} registers ${row.type}, which no source of ${workspace} exports as a union of two or more string words: name the closed union as an exported type in its own file, or take the lifecycle off`,
        );
    }
  }
  return { rows, faults } satisfies { rows: Row[]; faults: string[] };
}

/**
 * Rule (a): each closed state field at a door whose words no row registers, a sentence naming the field and the fix.
 * @param closed The closed fields the door walk found (`openStates`, `closed-state.ts`).
 * @param rows The registered rows, from `registry`.
 */
export const unregistered = (closed: readonly Closed[], rows: readonly Row[]) => {
  const known = new Set(rows.map((row) => keyOf(row.words)));
  return closed
    .filter(({ words }) => !known.has(keyOf(words)))
    .map(
      ({ key, words }) =>
        `${key} says a state (${words.join(', ')}) that no glossary row registers: register its type with a lifecycle on its row in its context's glossary.json, naming an inline union as an exported type first`,
    ) satisfies string[];
};

/** What one scan of the workspaces found: the comparisons counted, and each call of a machine's writer. */
export type Scan = { counts: Counts; writerCalls: WriterCall[] };

/**
 * Builds a program for each of `scanned` that holds a source, from its tsconfig, and reads each source: a comparison of a registered
 * lifecycle with a word, outside the own files of the rows of its words, is counted under the row's type and the file; each call of a
 * writer a machine row names, resolved to its declaration in the machine's store (a function or a constant at the top level of the file,
 * never a method of an object it builds), is listed.
 * @param root The repository's root folder.
 * @param listed The files git lists, by path from the root.
 * @param rows The registered rows, from `registry`.
 * @param scanned The workspaces to read, by path from the root.
 */
export function scan(root: string, listed: readonly string[], rows: readonly Row[], scanned: readonly string[] = SCANNED) {
  const byWords = new Map<string, Row[]>();
  for (const row of [...rows].sort((a, b) => a.type.localeCompare(b.type)))
    byWords.set(keyOf(row.words), [...(byWords.get(keyOf(row.words)) ?? []), row]);
  const machines = rows.flatMap((row) => (row.lifecycle.is === 'machine' ? [{ row, life: row.lifecycle }] : []));
  const counts: Counts = {};
  const writerCalls: WriterCall[] = [];
  for (const workspace of scanned) {
    const sources = listed.filter((file) => under(file, workspace) && isSource(file));
    if (sources.length === 0) continue;
    const program = ts.createProgram(
      sources.map((file) => path.join(root, file)),
      optionsOf(root, workspace),
    );
    const checker = program.getTypeChecker();
    const fromRoot = (file: string) => path.relative(root, path.resolve(file)).split(path.sep).join('/');

    const declaredType = (expression: ts.Expression) => {
      let inner = expression;
      while (ts.isParenthesizedExpression(inner) || ts.isNonNullExpression(inner)) inner = inner.expression;
      const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(inner) ? inner.name : inner);
      const own =
        symbol && symbol.flags & (ts.SymbolFlags.Property | ts.SymbolFlags.Variable) ? checker.getTypeOfSymbol(symbol) : undefined;
      return own ?? checker.getTypeAtLocation(inner);
    };

    const count = (file: string, expression: ts.Expression) => {
      const type = declaredType(expression);
      const words = wordsOf(type, checker);
      const matched = words && byWords.get(keyOf(words));
      const lifecycles = matched?.filter((row) => row.lifecycle.is !== 'not-a-lifecycle');
      if (!lifecycles?.length) return;
      const alias = type.aliasSymbol?.name ?? checker.getNonNullableType(type).aliasSymbol?.name;
      const own = lifecycles.flatMap((row) => ('files' in row.lifecycle ? row.lifecycle.files : []));
      const stores = lifecycles.flatMap((row) => (row.lifecycle.is === 'machine' ? [row.lifecycle.store] : []));
      if ([...own, ...stores].some((claimed) => under(file, claimed))) return;
      const chosen = lifecycles.find((row) => row.type === alias) ?? lifecycles[0];
      if (!chosen) return;
      counts[chosen.type] = { ...counts[chosen.type], [file]: (counts[chosen.type]?.[file] ?? 0) + 1 };
    };

    const isWord = (node: ts.Node) => ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
    const COMPARING = new Set([
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
    ]);

    const writerOf = (call: ts.CallExpression) => {
      const callee = ts.isPropertyAccessExpression(call.expression) ? call.expression.name : call.expression;
      const symbol = checker.getSymbolAtLocation(callee);
      const target = symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      return target?.declarations?.flatMap((declaration) => {
        const top =
          ts.isFunctionDeclaration(declaration) ||
          (ts.isVariableDeclaration(declaration) && ts.isSourceFile(declaration.parent.parent.parent));
        if (!top) return [];
        const declared = fromRoot(declaration.getSourceFile().fileName);
        return machines
          .filter(({ life }) => life.store === declared && life.writers.includes(target.name))
          .map(({ row }) => ({ type: row.type, writer: target.name })) satisfies { type: string; writer: string }[];
      });
    };

    const visit = (file: string) => {
      const read = (node: ts.Node) => {
        if (ts.isBinaryExpression(node) && COMPARING.has(node.operatorToken.kind)) {
          if (isWord(node.right)) count(file, node.left);
          else if (isWord(node.left)) count(file, node.right);
        } else if (ts.isCaseClause(node) && isWord(node.expression)) {
          const block = node.parent.parent;
          if (ts.isSwitchStatement(block)) count(file, block.expression);
        } else if (ts.isCallExpression(node) && machines.length > 0) {
          for (const found of writerOf(node) ?? []) writerCalls.push({ ...found, file });
        }
        ts.forEachChild(node, read);
      };
      return read;
    };

    for (const file of sources) {
      const source = program.getSourceFile(path.join(root, file));
      if (source) visit(file)(source);
    }
  }
  return { counts, writerCalls } satisfies Scan;
}

/** The place of the baseline, as a refusal names it. */
export const BASELINE = 'tools/guards/test/machines.baseline.ts';

/**
 * Rule (b): what the counts and the baseline disagree on, each a sentence naming the fix: a file the baseline does not hold, a count above
 * or below the measure, an entry for a file clean or gone, and a type no row registers as a lifecycle.
 * @param counts What `scan` counted.
 * @param baseline Today's counts, which only shrink (`machines.baseline.ts`).
 * @param rows The registered rows, from `registry`.
 * @param exists Whether a path from the root is on disk.
 */
export function countBreaks(counts: Counts, baseline: Counts, rows: readonly Row[], exists: (file: string) => boolean) {
  const out: string[] = [];
  for (const [type, found] of Object.entries(counts))
    for (const [file, count] of Object.entries(found))
      if (!(file in (baseline[type] ?? {})))
        out.push(
          `${file} compares ${type} with a word ${count} time(s), outside the type's own files: ask the type's move or reader function instead; never add it to ${BASELINE}`,
        );
  for (const [type, held] of Object.entries(baseline)) {
    if (!rows.some((row) => row.type === type && row.lifecycle.is !== 'not-a-lifecycle')) {
      out.push(`${BASELINE} holds ${type}, which no glossary row registers as a lifecycle: take its entries off, or register it`);
      continue;
    }
    for (const [file, allowed] of Object.entries(held)) {
      const count = counts[type]?.[file] ?? 0;
      const entry = `COMPARED_COUNTS[${JSON.stringify(type)}][${JSON.stringify(file)}]`;
      if (!exists(file)) out.push(`${file} is in ${BASELINE} but not on disk: where it moved, rename ${entry}; else take it off`);
      else if (count === 0) out.push(`${file} compares ${type} no more: take ${entry} off ${BASELINE}`);
      else if (count > allowed)
        out.push(
          `${file} compares ${type} ${count} time(s), more than the ${allowed} ${entry} allows: ask the type's move or reader function instead`,
        );
      else if (count < allowed)
        out.push(`${file} compares ${type} ${count} time(s), fewer than ${allowed}: lower ${entry} to ${count} in ${BASELINE}`);
    }
  }
  return out;
}

/**
 * Rule (c): each call of a machine's writer from a file that is not its store, and each machine whose store names no identifier equal to
 * its move function, a sentence naming the fix.
 * @param root The repository's root folder, where the stores are read.
 * @param calls Each call of a writer, from `scan`.
 * @param rows The registered rows, from `registry`.
 */
export function strayWrites(root: string, calls: readonly WriterCall[], rows: readonly Row[]) {
  const store = (type: string) => {
    const life = rows.find((row) => row.type === type)?.lifecycle;
    return life?.is === 'machine' ? life.store : '';
  };
  const stray = calls
    .filter((call) => call.file !== store(call.type))
    .map(
      (call) =>
        `${call.file} calls ${call.writer}, a writer of ${call.type}, outside its store ${store(call.type)}: call the store's verb, which asks the move function first`,
    );
  const unnamed = rows.flatMap((row) => {
    if (row.lifecycle.is !== 'machine') return [];
    const { store: at, move } = row.lifecycle;
    const text = fs.existsSync(path.join(root, at)) ? fs.readFileSync(path.join(root, at), 'utf8') : '';
    return new RegExp(`(?<![\\w$])${move}(?![\\w$])`).test(text)
      ? []
      : [`${at} names no ${move}, the move function of ${row.type}: ask it before each write in the store`];
  });
  return [...new Set(stray), ...unnamed] satisfies string[];
}

/** Today's registry, comparisons and writer calls over the repository. */
export const repositoryMeasure = () => {
  const listed = files();
  const { rows, faults } = registry(REPO, tablesIn(REPO), listed);
  return { listed, rows, faults, ...scan(REPO, listed, rows) };
};

if (import.meta.main) {
  const { counts, faults, rows } = repositoryMeasure();
  for (const fault of [...faults, ...unregistered(repositoryHits().closed, rows)]) console.error(fault);
  const types = Object.keys(counts).sort();
  console.log('export const COMPARED_COUNTS: Readonly<Record<string, Readonly<Record<string, number>>>> = {');
  for (const type of types) {
    console.log(`  ${type}: {`);
    for (const file of Object.keys(counts[type] ?? {}).sort()) console.log(`    '${file}': ${counts[type]?.[file]},`);
    console.log('  },');
  }
  console.log('};');
}
