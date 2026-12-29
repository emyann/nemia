/**
 * What a built script holds, read from its source map, and what each page asks for, read from Vite's manifest: the pure half of `entry.ts`.
 */
import path from 'node:path';

/** The fields of a source map this reads: the files a script was made from, and which of its characters came from which. */
export type ScriptMap = { sources: readonly string[]; mappings: string };

/** One chunk of Vite's `manifest.json`: its file, the chunks it imports at once and those it imports when asked. */
export type ManifestChunk = { file: string; isEntry?: boolean; imports?: readonly string[]; dynamicImports?: readonly string[] };

/** Vite's `manifest.json`: a chunk by its key, the path of the source it was made from where it has one. */
export type Manifest = Readonly<Record<string, ManifestChunk>>;

/** What no source is named for: the glue the bundler writes itself. */
const GLUE = 'the bundler';

const DIGITS = new Map(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').map((digit, at) => [digit, at] as const),
);

/** The numbers of one segment of a source map's mappings, base 64 variable-length quantities. */
function numbersOf(segment: string) {
  const numbers: number[] = [];
  let value = 0;
  let shift = 0;
  for (const digit of segment) {
    const bits = DIGITS.get(digit);
    if (bits === undefined) throw new Error(`${digit} is no digit of a source map's mappings: build the board again with its source maps`);
    value += (bits & 31) << shift;
    if (bits & 32) shift += 5;
    else {
      numbers.push(value & 1 ? -(value >>> 1) : value >>> 1);
      value = 0;
      shift = 0;
    }
  }
  return numbers;
}

/**
 * How many characters of `script` came from each of its sources, by the source's path as the map names it, or `the bundler`.
 * @param script The built script's text.
 * @param map Its source map.
 */
export function sourceSizes(script: string, map: ScriptMap) {
  const sizes = new Map<string, number>();
  const add = (source: string, size: number) => sizes.set(source, (sizes.get(source) ?? 0) + size);
  const lines = script.split('\n');
  let source = 0;
  for (const [at, mapped] of map.mappings.split(';').entries()) {
    let column = 0;
    let from = GLUE;
    for (const segment of mapped.split(',').filter(Boolean)) {
      const [columns = 0, sources] = numbersOf(segment);
      add(from, columns);
      column += columns;
      source += sources ?? 0;
      from = sources === undefined ? GLUE : (map.sources[source] ?? GLUE);
    }
    add(from, (lines[at]?.length ?? 0) - column);
  }
  return sizes;
}

/**
 * What a source is counted under: its npm package, or the folder of ours it is in, two folders deep under `src`.
 * @param source The source's path, as a source map names it.
 */
export function holderOf(source: string) {
  const parts = source.split('/');
  const installed = parts.lastIndexOf('node_modules');
  if (installed >= 0) return parts.slice(installed + 1, installed + (parts[installed + 1]?.startsWith('@') ? 3 : 2)).join('/');
  const src = parts.lastIndexOf('src');
  if (src < 1) return source;
  return [parts[src - 1], ...parts.slice(src, -1).slice(0, 3)].join('/');
}

/** The scripts `key`'s chunk is run with: its own file and every one it imports at once. */
function filesWith(manifest: Manifest, key: string, found = new Set<string>(), seen = new Set<string>()) {
  const chunk = manifest[key];
  if (chunk === undefined || seen.has(key)) return found;
  seen.add(key);
  found.add(chunk.file);
  for (const one of chunk.imports ?? []) filesWith(manifest, one, found, seen);
  return found;
}

/**
 * The scripts of the first load, and what each page asks for beyond them: the chunk its route draws it with, and those that one imports.
 * @param manifest Vite's manifest of the build.
 */
export function pagesOf(manifest: Manifest) {
  const entry = Object.keys(manifest).find((key) => manifest[key]?.isEntry);
  if (entry === undefined) throw new Error("the manifest names no entry: build the board's index.html with --manifest");
  const first = filesWith(manifest, entry);
  const pages = Object.keys(manifest).flatMap((key) => {
    const [source = '', split] = key.split('?');
    if (!source.startsWith('src/routes/') || split !== 'tsr-split=component') return [];
    return [{ page: path.basename(source, '.tsx'), files: [...filesWith(manifest, key)].filter((file) => !first.has(file)) }];
  });
  return { first: [...first], pages };
}
