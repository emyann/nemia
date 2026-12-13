/**
 * The measure `closed-state.test.ts` holds: each field at a door that names a state or a kind — `phase`, `status`, `state`, `kind`,
 * `type`, `reason` — whose type, null and undefined taken off, is `string` or a union with a `string` member. Read by the TypeScript
 * checker, not the text, so a field typed through an alias, an intersection, an `Omit<…>` or a schema's `.Type` is seen as what it
 * resolves to; a template literal and a branded string are no `string`.
 *
 * A door is each entry of agent-runtime's and agent-orchestrator's `exports` but `./testing` and `./package.json`, read from their
 * `package.json` so a new entry is read with no edit here, and each non-test `.ts` under `apps/api/src`, where the api declares its
 * answers. From each type a door exports the walk goes through unions, intersections, arrays, tuples, index signatures and property
 * types, visiting each instantiation of a named type once — `Page<'a'>` and `Page<string>` are each a type of their own, so a field
 * typed by a type parameter is judged at each — and keying what it finds by the file that declares it and its name; a type that
 * instantiates itself with ever larger arguments stops at `INSTANTIATIONS` of one name. It leaves out what is declared under
 * `node_modules`, and goes into no function's parameters or answer.
 *
 * A field is keyed `<file>#<Owner>.<path>.<prop>`: the file that declares the named type it sits in, from the root, that type's name,
 * and the way down to it (`[]` an array's or a tuple's element, `{}` an index signature's value). No line, so moving code moves no key.
 *
 * The same walk also finds each `closed` field: one named `phase`, `status` or `state` whose type, null and undefined taken off, is a union
 * of two or more string literals, with its words, sorted. `machines.test.ts` holds each to a row of a glossary table.
 *
 * Run as a program it prints today's open fields, each with the line that declares it: `node tools/guards/test/closed-state.ts` from the
 * root.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isMappedTypeNode, ScriptTarget, SyntaxKind } from 'tsrs/ast';
import { ModuleKind, ModuleResolutionKind, ObjectFlags, SymbolFlags, TypeFlags } from 'tsrs/sync';
import type { Checker, NodeHandle, ObjectType, Symbol, Type, TypeReference } from 'tsrs/sync';
import { programOf } from 'test-kit/compiler';
import { files, REPO } from 'test-kit/repo';

/** The names of a field that says a state or a kind. */
const STATE_NAMES = new Set(['phase', 'status', 'state', 'kind', 'type', 'reason']);

/** The packages whose `exports` are doors, by folder from the root. */
const PACKAGES = ['packages/agent-runtime', 'packages/agent-orchestrator'];

/** The entries of a package's `exports` that are no door. */
const NOT_DOORS = new Set(['./testing', './package.json']);

/** Whether `file`, a path from the root, is one of the api's doors: a `.ts` under its `src`, no test and no declaration. */
const apiDoor = (file: string) =>
  file.startsWith('apps/api/src/') && file.endsWith('.ts') && !file.endsWith('.d.ts') && !file.endsWith('.test.ts');

/** The door files of the repository at `root`, by path from it: the packages' `exports` entries, then the api's sources. */
const doors = (root = REPO, listed: readonly string[] = files()) => {
  const entries = PACKAGES.flatMap((dir) => {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, dir, 'package.json'), 'utf8')) as { exports?: Record<string, string> };
    return Object.entries(manifest.exports ?? {})
      .filter(([entry]) => !NOT_DOORS.has(entry))
      .map(([, target]) => path.posix.join(dir, target));
  });
  return [...entries, ...listed.filter(apiDoor).sort()] satisfies string[];
};

/** How many instantiations of one named type the walk enters, at most. */
const INSTANTIATIONS = 64;

export type Hit = { key: string; file: string; line: number };

/** A closed field at a door: its key, where it is declared, and its words, sorted. */
export type Closed = Hit & { words: string[] };

/** The names of a field whose closed words are a lifecycle's. */
const LIFECYCLE_NAMES = new Set(['phase', 'status', 'state']);

/**
 * The words of `type`, null and undefined taken off, where it is a union of two or more string literals and nothing else, sorted.
 * @param type The type to read, as a checker gives it.
 * @param checker The checker that gave it.
 */
export const wordsOf = (type: Type, checker: Checker) => {
  const plain = checker.getNonNullableType(type);
  if (!plain.isUnionType()) return undefined;
  const words = plain.getTypes().map((member) => (member.isStringLiteralType() ? member.value : undefined));
  return words.length >= 2 && words.every((word) => word !== undefined) ? ([...new Set(words)].sort() satisfies string[]) : undefined;
};

/** Whether `type`, null and undefined taken off, is `string` or a union one of whose members is. */
const open = (type: Type) =>
  type.isUnionType() ? type.getTypes().some((member) => (member.flags & TypeFlags.String) !== 0) : (type.flags & TypeFlags.String) !== 0;

const inNodeModules = (file: string) => file.split(/[\\/]/).includes('node_modules');

/**
 * Each field of the types the `files` (paths from `root`) export whose state or kind is open, as `hits`, and the key of every field
 * the walk read, as `visited`, which proves it read the doors, and each `closed` field, a state's words. A type named under
 * `node_modules` is not read, but for a mapped utility a type is made of (`Omit`, `Partial`, `Record`), whose fields are the
 * repository's, and the type arguments it is instantiated with.
 */
export const openStates = (files: readonly string[], root: string) => {
  const roots = files.map((file) => path.join(root, file));
  const { program, checker } = programOf(roots, {
    allowImportingTsExtensions: true,
    noEmit: true,
    module: ModuleKind.NodeNext,
    moduleResolution: ModuleResolutionKind.NodeNext,
    target: ScriptTarget.ES2022,
    strict: true,
    skipLibCheck: true,
  });
  try {
    return measured(roots, root, checker);
  } finally {
    program.dispose();
  }
};

/** The walk of `openStates`, over the program's `roots` as `checker` answers for it. */
const measured = (roots: readonly string[], root: string, checker: Checker) => {
  const fromRoot = (file: string) => path.relative(root, path.resolve(file)).split(path.sep).join('/');

  const hits = new Map<string, Hit>();
  const closed = new Map<string, Closed>();
  const visited = new Set<string>();
  const named = new Map<string, number>();
  const entered = new Set<number>();
  const anonymous = new Set<number>();

  const nodeOf = (handle: NodeHandle) => {
    const node = handle.resolve();
    if (node === undefined) throw new Error(`a declaration at ${handle.path} cannot be read: the program no longer holds it`);
    return node;
  };

  const files = new Map<string, string>();
  const fileOf = (handle: NodeHandle) => {
    const key = `${handle.path}#${handle.index}`;
    let file = files.get(key);
    if (file === undefined) {
      file = fromRoot(nodeOf(handle).getSourceFile().fileName);
      files.set(key, file);
    }
    return file;
  };

  const ours = (symbol: Symbol | undefined) => (symbol?.declarations ?? []).filter((d) => !inNodeModules(d.path)) satisfies NodeHandle[];

  /** Where a field is said to be: the file that declares the named type it sits in, that type's name, and its declaration. */
  type Owner = { file: string; name: string; declaration: NodeHandle };

  const ownerOf = (type: Type) => {
    const own = type.getSymbol();
    const symbol =
      type.getAliasSymbol() ??
      (type.flags & TypeFlags.Object && own && own.flags & (SymbolFlags.Interface | SymbolFlags.Class) ? own : undefined);
    const declaration = ours(symbol)[0];
    return (symbol && declaration ? { file: fileOf(declaration), name: symbol.name, declaration } : undefined) satisfies Owner | undefined;
  };

  const foreign = (type: Type) => {
    const symbol = type.getAliasSymbol() ?? (type.flags & TypeFlags.Object ? type.getSymbol() : undefined);
    if (!symbol?.declarations.length || ours(symbol).length) return false;
    const mapped =
      (type.flags & TypeFlags.Object && (type as ObjectType).objectFlags & ObjectFlags.Mapped) ||
      type.getAliasSymbol()?.declarations.some((d) => {
        if (d.kind !== SyntaxKind.TypeAliasDeclaration) return false;
        const declared = nodeOf(d);
        return 'type' in declared && isMappedTypeNode(declared.type as Parameters<typeof isMappedTypeNode>[0]);
      });
    return !mapped;
  };

  const argumentsOf = (type: Type) => {
    const aliased = type.getAliasTypeArguments();
    if (aliased.length > 0) return aliased;
    return (
      type.flags & TypeFlags.Object && (type as ObjectType).objectFlags & ObjectFlags.Reference
        ? checker.getTypeArguments(type as TypeReference)
        : []
    ) satisfies readonly Type[];
  };

  const placeOf = (handle: NodeHandle) => {
    const declaration = nodeOf(handle);
    const source = declaration.getSourceFile();
    return {
      file: fromRoot(source.fileName),
      line: source.getLineAndCharacterOfPosition(declaration.getStart()).line + 1,
    } satisfies { file: string; line: number };
  };

  const enter = (type: Type, owner: Owner) => {
    const key = `${owner.file}#${owner.name}`;
    const count = named.get(key) ?? 0;
    if (entered.has(type.id) || count >= INSTANTIATIONS) return;
    entered.add(type.id);
    named.set(key, count + 1);
    walk(type, owner, '', true);
  };

  const walk = (type: Type, owner: Owner, way: string, top = false) => {
    const own = top ? undefined : ownerOf(type);
    if (own) {
      for (const argument of argumentsOf(type)) walk(argument, owner, way);
      return enter(type, own);
    }
    if (type.isUnionType() || type.isIntersectionType()) {
      for (const member of type.getTypes()) walk(member, owner, way);
      return;
    }
    if (!(type.flags & TypeFlags.Object)) return;
    if (checker.isArrayType(type) || checker.isTupleType(type)) {
      for (const element of checker.getTypeArguments(type as TypeReference)) walk(element, owner, `${way}[]`);
      return;
    }
    if (type.getCallSignatures().length || type.getConstructSignatures().length) return;
    if (foreign(type)) {
      for (const argument of argumentsOf(type)) walk(argument, owner, way);
      return;
    }
    if (!top) {
      if (anonymous.has(type.id)) return;
      anonymous.add(type.id);
    }
    for (const info of checker.getIndexInfosOfType(type)) walk(info.valueType, owner, `${way}{}`);
    const properties = checker.getPropertiesOfType(type).filter((property) => !property.declarations.length || ours(property).length > 0);
    const types = properties.length > 0 ? checker.getTypeOfSymbol(properties) : [];
    for (const [i, property] of properties.entries()) {
      const at = `${way}.${property.name}`;
      const key = `${owner.file}#${owner.name}${at}`;
      visited.add(key);
      const of = types[i];
      if (of === undefined) continue;
      if (STATE_NAMES.has(property.name) && open(checker.getNonNullableType(of)))
        hits.set(key, { key, ...placeOf(ours(property)[0] ?? owner.declaration) });
      else {
        const words = LIFECYCLE_NAMES.has(property.name) ? wordsOf(of, checker) : undefined;
        if (words) closed.set(key, { key, ...placeOf(ours(property)[0] ?? owner.declaration), words });
        else walk(of, owner, at);
      }
    }
  };

  for (const door of roots) {
    const module = checker.getSymbolOfSourceFile(door);
    if (!module) continue;
    for (const exported of checker.getExportsOfModule(module)) {
      const symbol = exported.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      if (!(symbol.flags & (SymbolFlags.TypeAlias | SymbolFlags.Interface | SymbolFlags.Class))) continue;
      const declaration = ours(symbol)[0];
      if (declaration) enter(checker.getDeclaredTypeOfSymbol(symbol), { file: fileOf(declaration), name: symbol.name, declaration });
    }
  }
  return {
    hits: [...hits.values()].sort((a, b) => a.key.localeCompare(b.key)),
    closed: [...closed.values()].sort((a, b) => a.key.localeCompare(b.key)),
    visited: [...visited].sort(),
  } satisfies {
    hits: Hit[];
    closed: Closed[];
    visited: string[];
  };
};

/** The repository's open states today, over its doors. */
export const repositoryHits = () => openStates(doors(), REPO) satisfies { hits: Hit[]; visited: string[] };

if (import.meta.main) {
  for (const { key, file, line } of repositoryHits().hits) console.log(`${key} ${file}:${line}`);
}
