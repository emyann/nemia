/**
 * The board's build writes a brotli copy (`<file>.br`) and a gzip copy (`<file>.gz`) beside each compressible file of its output, once,
 * so the api's daemon compresses none of them per request (`apps/api/src/board/board.ts`, which answers the copy a request accepts). A file
 * under 1,024 bytes, the size Hono's `compress` leaves alone too, has none, nor a kind that is compressed already (fonts, images); a copy
 * no smaller than its file is not kept.
 */
import { brotliCompress, constants, gzip } from 'node:zlib';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

/** The plugin's name, which Storybook's config finds it by to leave it out. */
export const PRECOMPRESSED = 'nemia:precompressed';

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.svg', '.txt', '.webmanifest']);
const MINIMUM = 1024;
const brotli = promisify(brotliCompress);
const gzipped = promisify(gzip);

/**
 * Writes the copies of each compressible file of `files` under `dir`, in parallel.
 * @param dir The build's output folder.
 * @param files The paths written there, relative to `dir`.
 */
export async function precompress(dir: string, files: readonly string[]) {
  await Promise.all(
    files
      .filter((file) => COMPRESSIBLE.has(path.extname(file).toLowerCase()))
      .map(async (file) => {
        const full = path.join(dir, file);
        const bytes = await readFile(full);
        if (bytes.length < MINIMUM) return;
        const copies = await Promise.all([
          brotli(bytes, {
            params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY, [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length },
          }),
          gzipped(bytes, { level: constants.Z_BEST_COMPRESSION }),
        ]);
        await Promise.all(
          [`${full}.br`, `${full}.gz`].map(async (name, i) => {
            const copy = copies[i];
            if (copy !== undefined && copy.length < bytes.length) await writeFile(name, copy);
            else await rm(name, { force: true });
          }),
        );
      }),
  );
}

/** The Vite plugin that writes the copies after a build has written its bundle. */
export function precompressed() {
  return {
    name: PRECOMPRESSED,
    apply: 'build',
    async writeBundle(outputOptions, bundle) {
      if (outputOptions.dir === undefined) return;
      await precompress(outputOptions.dir, Object.keys(bundle));
    },
  } satisfies Plugin;
}
