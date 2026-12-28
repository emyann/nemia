/**
 * `components/index.d.ts`: for each component the entry exports, the props its code declares itself, as an interface `<Comp>Props`
 * with the comment written on each; then the board's icons as a namespace, and the helper types the entry exports or a listed prop
 * names. Documentation for a person and an agent, never compiled: a prop a component takes from React Aria or the DOM is left out.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isInterfaceDeclaration, isTypeAliasDeclaration, ScriptTarget, SyntaxKind } from 'tsrs/ast';
import type { Node, SourceFile } from 'tsrs/ast';
import { API, JsxEmit, ModuleKind, ModuleResolutionKind, SymbolFlags, TypeFormatFlags } from 'tsrs/sync';
import type { Checker, Program, NodeHandle, Symbol as TsSymbol } from 'tsrs/sync';
import { REPO, SRC, UI_SRC, WEB, WORK, requireOfTheBoard } from '../paths.ts';

/** The largest type written out whole; a longer one is written as its declaration says it. */
const LONGEST = 420;

/** The cap of the types' file, in bytes. */
const TYPES_CAP = 1.5 * 1024 * 1024;

const WIDE = TypeFormatFlags.NoTruncation | TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;

/** Whether a file, by its path, is the board's own code or the kit's. */
type Ours = (file: string) => boolean;

/** The program over the entry, resolving as the board does. */
const programOf = (api: API, entry: string) => {
  const roots = [path.join(WEB, 'node_modules'), path.join(REPO, 'node_modules')];
  return api.createProgram([entry], {
    target: ScriptTarget.ES2022,
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.Bundler,
    jsx: JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    types: [],
    paths: { '@/*': [`${SRC}/*`], '*': [...roots.map((root) => `${root}/@types/*`), ...roots.map((root) => `${root}/*`)] },
  });
};

/** Whether a file is the board's own, the kit's or the producer's generated code, never a package's, judged as `api` names a path. */
const oursBy = (api: API) => {
  const work = api.getCanonicalFileName(`${WORK}/`);
  const sources = [SRC, UI_SRC].map((folder) => api.getCanonicalFileName(`${folder}/`));
  return ((name) => {
    const file = api.getCanonicalFileName(name);
    if (file.startsWith(work)) return true;
    return sources.some((folder) => file.startsWith(folder)) && !file.includes('/node_modules/');
  }) satisfies Ours;
};

/** The doc comment's lines of `symbol`, indented as a member's. */
const commentOf = (checker: Checker, symbol: TsSymbol) => {
  const text = symbol.getDocumentationComment(checker).trim();
  if (!text) return [];
  const lines = text.split('\n').map((line) => line.trimEnd());
  return lines.length === 1 ? [`  /** ${lines[0]} */`] : ['  /**', ...lines.map((line) => `   * ${line}`.trimEnd()), '   */'];
};

/** A prop's type as written, or its declaration's text where the resolved type runs past `LONGEST`. */
const writtenType = (checker: Checker, ours: Ours, symbol: TsSymbol, at: SourceFile) => {
  const type = checker.getTypeOfSymbolAtLocation(symbol, at);
  const shown = type.isTypeParameter() ? (type.getConstraint() ?? type) : type;
  const resolved = checker
    .typeToString(shown, at, WIDE)
    .replace(/ \| undefined$/, '')
    .replace(/\bm\d+\./g, '');
  if (resolved.length <= LONGEST) return resolved;
  const declaration = symbol.declarations.find((one) => ours(one.path))?.resolve();
  const typed = declaration && 'type' in declaration ? (declaration.type as Node | undefined) : undefined;
  return typed ? typed.getText().replace(/\s+/g, ' ') : `${resolved.slice(0, LONGEST)} …`;
};

/** A component's own props: each with the symbols that declare it across the shapes of its props, and whether every shape has it. */
const propsOf = (checker: Checker, ours: Ours, symbol: TsSymbol, at: SourceFile) => {
  const [signature] = checker.getTypeOfSymbolAtLocation(symbol, at).getCallSignatures();
  const [given] = signature?.getParameters() ?? [];
  if (!given) return undefined;
  const props = checker.getTypeOfSymbolAtLocation(given, at);
  const shapes = (props.isUnionType() ? (props.getTypes() ?? []) : [props]).map((one) =>
    checker.getPropertiesOfType(checker.getApparentType(one)),
  );
  const own = new Map<string, TsSymbol[]>();
  for (const member of shapes.flat()) {
    if (member.declarations.length && !member.declarations.some((one) => ours(one.path))) continue;
    own.set(member.name, [...(own.get(member.name) ?? []), member]);
  }
  return [...own.entries()].map(([name, symbols]) => ({ name, symbols, everywhere: symbols.length === shapes.length }));
};

/** One prop's type across the shapes that have it, a pair of `true` and `false` said as `boolean`. */
const unionOf = (checker: Checker, ours: Ours, symbols: readonly TsSymbol[], at: SourceFile) => {
  const written = [...new Set(symbols.map((symbol) => writtenType(checker, ours, symbol, at)))];
  const told = written.length > 1 ? written.filter((one) => one !== 'undefined') : written;
  const both = told.includes('true') && told.includes('false');
  return (both ? ['boolean', ...told.filter((one) => one !== 'true' && one !== 'false' && one !== 'boolean')] : told).join(' | ');
};

/** The interface of one component, or undefined for an export that is no component. */
const interfaceOf = (checker: Checker, ours: Ours, name: string, target: TsSymbol, at: SourceFile) => {
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name) || !(target.flags & SymbolFlags.Value) || name.endsWith('Icon')) return undefined;
  const props = propsOf(checker, ours, target, at);
  if (!props) return undefined;
  const lines = props.flatMap(({ name: prop, symbols, everywhere }) => {
    const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(prop) ? prop : JSON.stringify(prop);
    const optional = !everywhere || symbols.some((one) => one.flags & SymbolFlags.Optional);
    const comment = symbols.map((one) => commentOf(checker, one)).find((found) => found.length > 0) ?? [];
    return [...comment, `  ${key}${optional ? '?' : ''}: ${unionOf(checker, ours, symbols, at)};`];
  });
  const about = target.getDocumentationComment(checker).trim();
  const head = about ? ['/**', ...about.split('\n').map((line) => ` * ${line}`.trimEnd()), ' */'] : [];
  return [
    ...head,
    `export interface ${name}Props {`,
    ...lines,
    '}',
    `export declare const ${name}: (props: ${name}Props) => unknown;`,
  ].join('\n');
};

/** The type aliases and interfaces of the board's own files, by name, for a prop that names one. */
const localTypes = (program: Program, ours: Ours) => {
  const local = new Map<string, string>();
  for (const name of program.getSourceFileNames().filter(ours)) {
    const file = program.getSourceFile(name);
    for (const statement of file?.statements ?? [])
      if ((isTypeAliasDeclaration(statement) || isInterfaceDeclaration(statement)) && !local.has(statement.name.text))
        local.set(statement.name.text, statement.getText().replace(/^export\s+/, ''));
  }
  return local;
};

/** Whether a declaration is a type alias or an interface. */
const isTypeOrInterface = (declaration: NodeHandle) =>
  declaration.kind === SyntaxKind.TypeAliasDeclaration || declaration.kind === SyntaxKind.InterfaceDeclaration;

/** The helper types: the ones the entry exports, then, three rounds deep, the board's own types a written line names. */
const helpersOf = (
  program: Program,
  ours: Ours,
  exported: readonly TsSymbol[],
  resolved: (symbol: TsSymbol) => TsSymbol,
  interfaces: string,
) => {
  const helpers = exported
    .map(resolved)
    .filter((target) => !(target.flags & SymbolFlags.Value) && !target.name.endsWith('Props'))
    .flatMap((target) => target.declarations.find((one) => ours(one.path) && isTypeOrInterface(one)))
    .flatMap((declaration) => declaration?.resolve() ?? [])
    .map((declaration) => declaration.getText());
  const local = localTypes(program, ours);
  for (let round = 0; round < 3; round += 1) {
    const body = `${interfaces}\n${helpers.join('\n')}`;
    for (const [name, written] of local) {
      const defined = new RegExp(`\\b(?:type|interface) ${name}\\b`).test(body);
      if (!defined && name.length >= 3 && new RegExp(`[:|<(\\[] ?${name}\\b`).test(body)) helpers.push(`export ${written}`);
    }
  }
  return helpers;
};

/** The icons' namespace, each a lucide icon by its name. */
const iconsBlock = (icons: readonly string[]) => {
  const lucide = (JSON.parse(fs.readFileSync(requireOfTheBoard.resolve('lucide-react/package.json'), 'utf8')) as { version: string })
    .version;
  return [
    '/**',
    ` * The lucide icons the board's own code imports (lucide-react ${lucide}), as one namespace, \`Nemia.Icons\`: the board's sidebar, header,`,
    ' * chips and controls draw these. Each is an icon component that a kit part takes where it asks for an `icon` (an `IconComponent`).',
    ' */',
    'export declare namespace Icons {',
    ...icons.map((name) => `  const ${name}: LucideIcon;`),
    '}',
    "/** lucide's icon: an SVG drawn at `size` (24 by default) in `color` (currentColor by default), which also takes the SVG element's props. */",
    'export type LucideIcon = (props: { size?: number | string; color?: string; strokeWidth?: number | string; absoluteStrokeWidth?: boolean; className?: string }) => unknown;',
  ].join('\n');
};

/** A shared package's namespace of `window.Nemia`: its name, the package, and the names it holds. */
type SharedSpace = { readonly space: string; readonly from: string; readonly names: readonly string[] };

/** The shared packages' namespaces, each declaring only the names it holds, each typed as its package types it. */
const sharedBlock = (shared: readonly SharedSpace[]) =>
  shared
    .map(({ space, from, names }) =>
      [
        `/** \`Nemia.${space}\`, from ${from}: only the names the stories take from it, the rest of the package left out of the script. */`,
        `export declare namespace ${space} {`,
        ...names.map((name) => `  const ${name}: typeof import(${JSON.stringify(from)}).${name};`),
        '}',
      ].join('\n'),
    )
    .join('\n\n');

/** Each line not of a comment, with a type the entry reaches through a module import (an alias, a dot, a name) written by its name. */
const plainNames = (text: string) => {
  const comment = (line: string) => /^\s*(\/\*\*|\*)/.test(line);
  const plain = text
    .split('\n')
    .map((line) => (comment(line) ? line : line.replace(/(?<![\w.])m\d+\.(?=[A-Za-z_$])/g, '')))
    .join('\n');
  const code = plain
    .split('\n')
    .filter((line) => !comment(line))
    .join('\n');
  if (/(?<![\w.*] ?)\bm\d+\.[A-Z]/.test(code))
    throw new Error("a type of index.d.ts is still named through the entry's module aliases: read plainNames");
  return plain;
};

/**
 * index.d.ts's text, read through `api`; refused past its cap.
 * @param api the compiler to read through.
 * @param entry the generated entry.
 * @param icons the board's icons.
 * @param shared the shared packages' namespaces.
 */
const typesIn = (api: API, entry: string, icons: readonly string[], shared: readonly SharedSpace[]) => {
  const program = programOf(api, entry);
  const { checker } = program.getProject();
  const ours = oursBy(api);
  const source = program.getSourceFile(entry);
  const module = source ? checker.getSymbolOfSourceFile(entry) : undefined;
  if (!source || !module) throw new Error(`TypeScript could not read the generated entry ${entry}: read the errors esbuild gave for it`);
  const exported = checker.getExportsOfModule(module);
  const resolved = (symbol: TsSymbol) => (symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  const interfaces = exported
    .map((symbol) => ({ name: symbol.name, text: interfaceOf(checker, ours, symbol.name, resolved(symbol), source) }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((one) => one.text ?? []);
  const helpers = helpersOf(program, ours, exported, resolved, interfaces.join('\n'));
  const text = [
    '/**',
    " * Nemia's components (the kit's, the look's parts, the board's components that have stories, and NemiaRoot), the board's icons and",
    " * the shared packages' namespaces, as documentation: each component's props are the ones the code declares itself. A component also takes the props of the React Aria",
    " * component it is built on, and the DOM's, which are not listed. Never compiled.",
    ' */',
    '',
    interfaces.join('\n\n'),
    '',
    iconsBlock(icons),
    '',
    sharedBlock(shared),
    '',
    '/** Helper types. */',
    '',
    helpers.join('\n\n'),
    '',
  ].join('\n');
  if (Buffer.byteLength(text) > TYPES_CAP)
    throw new Error(`index.d.ts is ${Buffer.byteLength(text)} bytes, over its 1.5 MB cap: list fewer helpers`);
  return plainNames(text);
};

/**
 * index.d.ts's text; refused past its cap. It reads through a tsrs child of its own, closed when the text is written or refused.
 * @param entry the generated entry.
 * @param icons the board's icons.
 * @param shared the shared packages' namespaces, each with the names it holds.
 */
export const typesOf = (entry: string, icons: readonly string[], shared: readonly SharedSpace[]) => {
  const api = new API();
  try {
    return typesIn(api, entry, icons, shared);
  } finally {
    api.close();
  }
};
