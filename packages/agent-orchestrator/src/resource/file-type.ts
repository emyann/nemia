/**
 * The type a file is served with and what the board does with it, by its extension (`typeOf`): one table for every route that serves a
 * file, whatever it reads it from. Pure.
 */
import path from 'node:path';
import type { ArtifactKind } from 'objects';

/**
 * By extension: the type a file is served with, and what the board does with it. Text a step wrote is shown as text. An HTML or a script
 * file among it is an agent's text too: as `text/plain`, a tab shows it rather than running it on the board's origin.
 */
const TYPES: Record<string, { type: string; kind: ArtifactKind }> = {
  '.png': { type: 'image/png', kind: 'image' },
  '.jpg': { type: 'image/jpeg', kind: 'image' },
  '.jpeg': { type: 'image/jpeg', kind: 'image' },
  '.gif': { type: 'image/gif', kind: 'image' },
  '.webp': { type: 'image/webp', kind: 'image' },
  '.avif': { type: 'image/avif', kind: 'image' },
  '.svg': { type: 'image/svg+xml', kind: 'image' },
  '.json': { type: 'application/json; charset=utf-8', kind: 'text' },
  '.pdf': { type: 'application/pdf', kind: 'other' },
  ...Object.fromEntries(
    [
      '.txt',
      '.md',
      '.log',
      '.stdout',
      '.stderr',
      '.csv',
      '.tsv',
      '.yaml',
      '.yml',
      '.xml',
      '.html',
      '.diff',
      '.patch',
      '.ts',
      '.tsx',
      '.js',
      '.css',
      '.sh',
    ].map((ext) => [ext, { type: 'text/plain; charset=utf-8', kind: 'text' as const }]),
  ),
};

/**
 * The type the file `name` is served with, by its extension, and what the board does with it; an unknown one is bytes, linked.
 * @param name The file's name.
 */
export const typeOf = (name: string) =>
  TYPES[path.extname(name).toLowerCase()] ?? { type: 'application/octet-stream', kind: 'other' as const };
