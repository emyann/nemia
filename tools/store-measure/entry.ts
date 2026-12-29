/**
 * What the board's first load holds, by package and by page: `node tools/store-measure/entry.ts [--board <dir>]`.
 *
 * It builds the board into the temp folder with its source maps and Vite's manifest, unless `--board` names one built so (`vp build
 * --sourcemap --manifest`), and prints: the scripts `index.html` asks for, their size and their size in brotli, as the daemon sends them;
 * what those hold, by npm package and by folder of ours, in minified characters; and for each page what it asks for beyond them, in
 * brotli. Sizes are exact and need no quiet machine. Exit 2 for what it cannot be called with.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { holderOf, type Manifest, pagesOf, type ScriptMap, sourceSizes } from './entry-figures.ts';
import { built } from './page.ts';

const USAGE = 'usage: node tools/store-measure/entry.ts [--board <dir>]';
const MANIFEST = path.join('.vite', 'manifest.json');

/** What holds less than this many characters is summed under one line. */
const LEAST = 5_000;

const kb = (bytes: number) => (bytes / 1000).toFixed(1).padStart(8);

/**
 * The board the arguments name, undefined for one to build, or the words that say how to call the measure.
 * @param args The command's arguments.
 */
export function entryArgsOf(args: readonly string[]) {
  if (args.length === 0) return { board: undefined };
  const [flag, board, ...more] = args;
  if (flag !== '--board' || board === undefined || more.length > 0) return USAGE;
  if (!fs.existsSync(path.join(board, MANIFEST)))
    return `--board ${board} holds no ${MANIFEST}: build it with vp build --sourcemap --manifest, or leave --board out. ${USAGE}`;
  return { board };
}

/** The source map of the script `file` of the board at `dir`; one the bundler wrote whole has none. */
function mapOf(dir: string, file: string) {
  const map = path.join(dir, `${file}.map`);
  return fs.existsSync(map) ? (JSON.parse(fs.readFileSync(map, 'utf8')) as ScriptMap) : { sources: [], mappings: '' };
}

/**
 * The report of the board built at `dir`.
 * @param dir The built board, with its source maps and its manifest.
 */
function reported(dir: string) {
  const read = (file: string) => fs.readFileSync(path.join(dir, file), 'utf8');
  const sent = (file: string) => brotliCompressSync(fs.readFileSync(path.join(dir, file))).length;
  const { first, pages } = pagesOf(JSON.parse(read(MANIFEST)) as Manifest);
  const holders = new Map<string, number>();
  for (const file of first)
    for (const [source, size] of sourceSizes(read(file), mapOf(dir, file)))
      holders.set(holderOf(source), (holders.get(holderOf(source)) ?? 0) + size);
  const ranked = [...holders].sort((a, b) => b[1] - a[1]);
  const small = ranked.filter(([, size]) => size < LEAST);
  const asked = pages.map(({ page, files }) => ({ page, files: files.length, size: files.reduce((sum, file) => sum + sent(file), 0) }));
  return [
    'The first load, KB in brotli and KB minified:',
    ...first.map((file) => `${kb(sent(file))} ${kb(fs.statSync(path.join(dir, file)).size)}  ${file}`),
    `${kb(first.reduce((sum, file) => sum + sent(file), 0))} ${kb(first.reduce((sum, file) => sum + fs.statSync(path.join(dir, file)).size, 0))}  together`,
    '',
    'What it holds, KB minified:',
    ...ranked.filter(([, size]) => size >= LEAST).map(([holder, size]) => `${kb(size)}  ${holder}`),
    `${kb(small.reduce((sum, [, size]) => sum + size, 0))}  ${small.length} others under ${LEAST / 1000} KB each`,
    '',
    'What each page asks for beyond it, KB in brotli and scripts:',
    ...asked.sort((a, b) => b.size - a.size).map(({ page, files, size }) => `${kb(size)} ${String(files).padStart(4)}  ${page}`),
    '',
  ].join('\n');
}

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export function main(args: readonly string[]) {
  const asked = entryArgsOf(args);
  if (typeof asked === 'string') {
    process.stderr.write(`store-measure entry: ${asked}\n`);
    return 2;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'store-measure-entry-'));
  try {
    if (asked.board === undefined) built(tmp, ['--sourcemap', '--manifest']);
    process.stdout.write(reported(asked.board ?? tmp));
    return 0;
  } catch (err) {
    process.stderr.write(`store-measure entry: ${(err as Error).message}\n`);
    return 1;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(main(process.argv.slice(2)));
