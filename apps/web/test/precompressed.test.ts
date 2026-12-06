/**
 * The board's build writes a brotli and a gzip copy beside each compressible file of at least 1,024 bytes (`precompressed.ts`), each
 * decompressing to the file's bytes, and none beside a small file or a kind that is compressed already.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { scratch } from 'test-kit/scratch';
import { precompress } from '../precompressed.ts';

test('a compressible file of 1,024 bytes or more gets a brotli and a gzip copy that decompress to it, and no other file does', async () => {
  const dir = scratch('nemia-web-precompressed-');
  const text = `export const a = "${'board '.repeat(400)}";\n`;
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'a.js'), text);
  fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><title>${'board '.repeat(400)}</title>`);
  fs.writeFileSync(path.join(dir, 'assets', 'small.js'), 'export const a = 1;');
  fs.writeFileSync(path.join(dir, 'assets', 'f.woff2'), 'font '.repeat(400));
  await precompress(dir, ['assets/a.js', 'index.html', 'assets/small.js', 'assets/f.woff2']);
  for (const file of ['assets/a.js', 'index.html']) {
    const plain = fs.readFileSync(path.join(dir, file));
    assert.deepEqual(brotliDecompressSync(fs.readFileSync(path.join(dir, `${file}.br`))), plain, file);
    assert.deepEqual(gunzipSync(fs.readFileSync(path.join(dir, `${file}.gz`))), plain, file);
  }
  for (const file of ['assets/small.js', 'assets/f.woff2']) {
    assert.equal(fs.existsSync(path.join(dir, `${file}.br`)), false, file);
    assert.equal(fs.existsSync(path.join(dir, `${file}.gz`)), false, file);
  }
});
