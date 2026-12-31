/**
 * The files of a run's step, or those its gate asks about, as the viewer's sheet lists and opens them: how each opens (`runFileOpens`,
 * proved by `contracts/run-file.contract.ts`) and its row in the tree beside it (`runFileRows`). Pure.
 */
import { bytesWord } from 'ui/facts/bytesWord';
import type { FileTreeRow } from '@/components/look';
import type { RunFileFacts, RunFileOpensOf } from '../../contracts/run-file.contract.ts';
import { extensionOf, READ_MOST, treeWordOf } from 'ui/facts/fileForms';
import type { FileFacts } from 'ui/facts/filesShown';
import { fileKey } from 'ui/facts/fileKey';
import { goneWord, isGone } from 'ui/facts/goneWord';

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
  return { stands: isGone(file) ? file.state : 'unserved' } satisfies RunFileFacts;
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

/** What a file's row says after its name: its size, how one listed with none changed, or why it opens nothing, with its last size. */
const wordOfFile = (file: FileFacts) => {
  if ('url' in file) return file.size === undefined ? ('mark' in file ? (file.mark ?? null) : null) : bytesWord(file.size);
  return isGone(file) ? goneWord(file) : 'not served';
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

/** The rows of the files `placed` in the folder `at`, each folder where its first file came, counted where they are the `whole`. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const rowsIn = (at: string, placed: readonly Placed[], depth: number, whole: boolean): FileTreeRow[] => {
  const seen = new Set<string>();
  return placed.flatMap(({ parts, file }) => {
    const [name = fileKey(file), ...rest] = parts;
    if (rest.length === 0) return [fileRow(file, name, depth)];
    if (seen.has(name)) return [];
    seen.add(name);
    const held = placed.filter((one) => one.parts.length > 1 && one.parts[0] === name);
    const id = `${at}${name}/`;
    const inside = held.map((one) => ({ parts: one.parts.slice(1), file: one.file }));
    return [
      { id, name, glyph: 'folder', word: whole ? String(held.length) : null, depth, opens: false },
      ...rowsIn(id, inside, depth + 1, whole),
    ];
  });
};

/**
 * The files as the rows of a tree: each under the folders its path names, each folder once, where its first file came, with how many files
 * are under it at every depth; each file with its size, or what is said of one listed with none. A folder's id is `<path>/`, which no
 * file's is. A file outside every folder of its step is one row at the top, by its path.
 * @param files The files, in the order the tree lists them.
 * @param whole Whether they are every file; where more are left to read, a folder is not counted.
 */
export const runFileRows = (files: readonly FileFacts[], whole = true) =>
  rowsIn(
    '',
    files.map((file) => ({
      parts: file.relativePath === undefined && !('name' in file) ? [file.path] : fileKey(file).split('/').filter(Boolean),
      file,
    })),
    0,
    whole,
  );
