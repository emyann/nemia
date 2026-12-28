/**
 * The files of a run's step, or those its gate asks about, as the viewer's sheet lists and opens them: how each opens (`runFileOpens`,
 * proved by `contracts/run-file.contract.ts`), its row in the tree beside it (`runFileRows`) and a size in words (`bytesWord`). Pure.
 */
import type { FileTreeRow } from '@/components/look';
import type { RunFileFacts, RunFileOpensOf } from '../../contracts/run-file.contract.ts';
import { extensionOf, READ_MOST, treeWordOf } from './fileForms.ts';
import type { FileFacts } from './filesShown.ts';
import { fileKey } from './stepPart.ts';

/**
 * Bytes as a person reads them, as the CLI's `prune` prints a worktree's size (`sizeOf`).
 * @param bytes The size, in bytes.
 */
export const bytesWord = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KB`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
        : `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** The last part of a path. */
const lastOf = (key: string) => key.slice(key.lastIndexOf('/') + 1);

/**
 * What the choice of how a file opens reads of it. One listed with no size counts as 0, so a text of a gate is read here, as the gate's own
 * frame reads it.
 * @param file The file, as the api lists it.
 */
export const factsOfFile = (file: FileFacts) => {
  if ('url' in file)
    return {
      stands: 'served',
      kind: file.kind,
      extension: extensionOf(lastOf(fileKey(file))),
      size: file.size ?? 0,
    } satisfies RunFileFacts;
  return { stands: 'pruned' in file ? 'pruned' : 'unserved' } satisfies RunFileFacts;
};

/**
 * How a step's file opens: a picture in the frame, a text in the reader as markdown or as source, any other as a download, and one with
 * nothing to open by why.
 * @public tsverify proves it through this export.
 * @param file What is known of the file (`factsOfFile`).
 */
export const runFileOpens: RunFileOpensOf = (file) => {
  if (file.stands !== 'served') return file.stands;
  if (file.kind === 'image') return 'frame';
  if (file.kind !== 'text' || file.size > READ_MOST) return 'download';
  return file.extension === 'md' || file.extension === 'markdown' ? 'markdown' : 'source';
};

/** What a file's row says after its name: its size, what is said of one listed with none, or why it opens nothing. */
const wordOfFile = (file: FileFacts) => {
  if ('url' in file) return file.size === undefined ? (file.says ?? null) : bytesWord(file.size);
  return 'pruned' in file ? 'pruned' : 'not served';
};

/** A file's row in the tree. */
const fileRow = (file: FileFacts, name: string, depth: number) => {
  const picture = 'url' in file && file.kind === 'image';
  return {
    id: fileKey(file),
    name,
    glyph: picture ? 'picture' : treeWordOf(name, null).glyph,
    word: wordOfFile(file),
    depth,
    ...('url' in file ? {} : { opens: false }),
  } satisfies FileTreeRow;
};

/** A file and what is left of its path below the folder it is looked at in. */
type Placed = { readonly parts: readonly string[]; readonly file: FileFacts };

/** The rows of the files `placed` in the folder `at`, each folder where its first file came. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const rowsIn = (at: string, placed: readonly Placed[], depth: number): FileTreeRow[] => {
  const seen = new Set<string>();
  return placed.flatMap(({ parts, file }) => {
    const [name = fileKey(file), ...rest] = parts;
    if (rest.length === 0) return [fileRow(file, name, depth)];
    if (seen.has(name)) return [];
    seen.add(name);
    const held = placed.filter((one) => one.parts.length > 1 && one.parts[0] === name);
    const id = `${at}${name}/`;
    const inside = held.map((one) => ({ parts: one.parts.slice(1), file: one.file }));
    return [{ id, name, glyph: 'folder', word: String(held.length), depth, opens: false }, ...rowsIn(id, inside, depth + 1)];
  });
};

/**
 * The files as the rows of a tree: each under the folders its path names, each folder once, where its first file came, with how many files
 * are under it at every depth; each file with its size, or what is said of one listed with none. A folder's id is `<path>/`, which no
 * file's is. A file outside every folder of its step is one row at the top, by its path.
 * @param files The files, in the order the tree lists them.
 */
export const runFileRows = (files: readonly FileFacts[]) =>
  rowsIn(
    '',
    files.map((file) => ({
      parts: file.relativePath === undefined && !('name' in file) ? [file.path] : fileKey(file).split('/').filter(Boolean),
      file,
    })),
    0,
  );
