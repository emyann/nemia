/**
 * What the look's files frame is handed of a step's files, in the step's panel, at its gate and in the viewer's sheet, and of the files
 * a gate asks about (`owedFiles`, `gateOwed.ts`): how each file is
 * shown (`fileShown`, proved by `contracts/files-shown.contract.ts`), their order, which one an address names, a pair's name and the
 * line that counts them. Which picture is the before of which is the api's answer (`before`, `beforeOf`), never read from a name here.
 * Pure.
 */
import type { FileShownOf, FilesPlace } from '../../contracts/files-shown.contract.ts';
import type { StepArtifact } from './closeoutParts.ts';
import { fileKey } from './fileKey.ts';
import { previewOf, thumbnailOf } from './servedPicture.ts';
import { extensionOf, viewerOf } from './viewers.ts';

/** A file the api serves: its name, its link and its kind. */
export type ServedFile = Extract<StepArtifact, { url: string }>;

/**
 * What is read of a file served: its size is only its reader's, so a file listed with none, as a gate lists its files, is shown too. `mark`
 * is the word of how it changed, where the list says it.
 */
type ServedFacts = Omit<ServedFile, 'size'> & { readonly size?: number | undefined; readonly mark?: string | undefined };

/** What is read of any file. */
export type FileFacts = ServedFacts | StepArtifact;

/**
 * A file the frame shows, known by its key (`fileKey`), as the look's `FrameFile` takes it: a text's `src` is where it is read, a
 * picture's and a pair's where their previews are, `full` where the originals are, and `thumb` where the small picture of a plate is, a
 * pair's being its after's. `mark` is the word of how it changed and `size` its bytes, a pair's being its after's, each where known.
 */
export type FramedFile = {
  readonly id: string;
  readonly name: string;
  readonly says: string | null;
  readonly mark?: string;
  readonly size?: number;
} & (
  | { readonly kind: 'picture'; readonly src: string; readonly thumb: string; readonly full: string }
  | {
      readonly kind: 'pair';
      readonly before: string;
      readonly after: string;
      readonly thumb: string;
      readonly full: { readonly before: string; readonly after: string };
    }
  | { readonly kind: 'text'; readonly src: string }
);

/**
 * How a file is shown: in the frame as a pair, a picture or a text, as a chip, as a line, or in the pair of its after.
 * @param file What is known of the file.
 * @param place Where the step's files are drawn.
 * @public tsverify proves it through this export.
 */
export const fileShown: FileShownOf = (file, place) => {
  if (!file.served) return 'line';
  if (file.hasBefore) return 'pair';
  if (file.isBefore) return 'in-its-pair';
  if (file.viewer === 'picture') return 'picture';
  if (file.viewer === 'none') return 'chip';
  return file.viewer === 'json' && place === 'panel' ? 'chip' : 'text';
};

/** The viewer that draws a file: by the kind the api serves it as and its name's extension; none for one it does not serve. */
const viewerOfFile = (file: FileFacts) => viewerOf({ kind: 'url' in file ? file.kind : null, extension: extensionOf(fileKey(file)) });

/** Where the api serves the before of a picture, or null where it serves none. */
const beforeOfFile = (file: FileFacts) =>
  viewerOfFile(file) === 'picture' && file.before !== undefined && 'url' in file.before ? file.before : null;

/** The file whose pair shows `file`, its before, or undefined where none of `files` does. */
const afterOf = <F extends FileFacts>(files: readonly F[], file: F) =>
  file.beforeOf === undefined || beforeOfFile(file) !== null || viewerOfFile(file) !== 'picture'
    ? undefined
    : files.find((other) => fileKey(other) === file.beforeOf && beforeOfFile(other) !== null);

/** A name without its extension and without `-<word>` at its end, or null where it does not end so or nothing is left. */
function stemOf(name: string, word: 'before' | 'after') {
  const extension = extensionOf(name);
  const bare = extension === '' ? name : name.slice(0, -(extension.length + 1));
  if (!bare.endsWith(`-${word}`)) return null;
  const stem = bare.slice(0, -(word.length + 1));
  return stem === '' || stem.endsWith('/') ? null : stem;
}

/**
 * What a pair is called: `x` for `x-after` with `x-before` in the same folder, and the after's own name for any other.
 * @param after The after's path.
 * @param before The before's path.
 */
export function pairNameOf(after: string, before: string) {
  const stem = stemOf(after, 'after');
  return stem !== null && stem === stemOf(before, 'before') ? stem : after;
}

/** The files in the frame by their order: the pictures, a pair as one, then the texts, then JSON. */
const RANK = { picture: 0, text: 1, json: 2 } as const;

/** Where a file stands in that order. */
const rankOf = (file: ServedFacts) => {
  const viewer = viewerOfFile(file);
  return viewer === 'picture' || viewer === 'json' ? RANK[viewer] : RANK.text;
};

/** A served file as the frame takes it. */
function framedFile(file: ServedFacts) {
  const said = {
    id: fileKey(file),
    name: file.name,
    says: file.says ?? null,
    ...(file.mark === undefined ? {} : { mark: file.mark }),
    ...(file.size === undefined ? {} : { size: file.size }),
  };
  const before = beforeOfFile(file);
  const thumb = thumbnailOf(file.url);
  if (before) {
    const name = pairNameOf(file.name, before.path);
    const full = { before: before.url, after: file.url };
    const previews = { before: previewOf(full.before, full.after), after: previewOf(full.after, full.before) };
    return { ...said, kind: 'pair', name, ...previews, thumb, full } satisfies FramedFile;
  }
  if (file.kind === 'image') return { ...said, kind: 'picture', src: previewOf(file.url), thumb, full: file.url } satisfies FramedFile;
  return { ...said, kind: 'text', src: file.url } satisfies FramedFile;
}

/**
 * A step's files as they are drawn: those in the frame, pictures first and then texts, each kind in the order given; the served ones the
 * frame cannot show there, each a chip; and those the api does not serve, each a line.
 * @param files The files, in the closeout's order, or the gate's.
 * @param place Where they are drawn: a panel leaves JSON to a chip, the viewer reads it last.
 */
export function filesShown<F extends FileFacts>(files: readonly F[], place: FilesPlace) {
  type Served = Extract<F, { url: string }>;
  const framed: Served[] = [];
  const chips: Served[] = [];
  const lines: F[] = [];
  for (const file of files) {
    const shown = fileShown(
      {
        served: 'url' in file,
        viewer: viewerOfFile(file),
        hasBefore: beforeOfFile(file) !== null,
        isBefore: afterOf(files, file) !== undefined,
      },
      place,
    );
    if (shown === 'in-its-pair') continue;
    if (!('url' in file)) lines.push(file);
    else if (shown === 'chip') chips.push(file as Served);
    else framed.push(file as Served);
  }
  return { framed: framed.sort((a, b) => rankOf(a) - rankOf(b)).map(framedFile) as readonly FramedFile[], chips, lines };
}

/**
 * The file an address's path names: a pair's after for the path of either of its two; none for a path no file has, nor for a file
 * outside every folder of its step, which nothing addresses.
 * @param files The files among which it is looked for.
 * @param path The path, as the address has it.
 */
export function fileNamed<F extends FileFacts>(files: readonly F[], path: string) {
  const file = files.find((one) => fileKey(one) === path && (one.relativePath !== undefined || 'name' in one));
  return file && (afterOf(files, file) ?? file);
}

/** `count` of a thing, in words. */
const counted = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * The line that counts the files in the frame: `4 changes · 8 pictures · 1 text`, a change being a pair; null for one file alone.
 * @param framed The files in the frame.
 */
export function countsSaid(framed: readonly FramedFile[]) {
  if (framed.length < 2) return null;
  const of = (kind: FramedFile['kind']) => framed.filter((file) => file.kind === kind).length;
  const pairs = of('pair');
  const pictures = pairs * 2 + of('picture');
  const texts = of('text');
  return [
    ...(pairs > 0 ? [counted(pairs, 'change')] : []),
    ...(pictures > 0 ? [counted(pictures, 'picture')] : []),
    ...(texts > 0 ? [counted(texts, 'text')] : []),
  ].join(' · ');
}

/**
 * How `files` are shown at `place`: those the frame takes and the rest, a text among the rest where nothing `reads` one.
 * @param files The files.
 * @param place Where they are drawn.
 * @param reads Whether a text is read there.
 */
export const framedOf = <F extends FileFacts>(files: readonly F[], place: 'panel' | 'viewer', reads: boolean) => {
  const { framed, chips, lines } = filesShown(files, place);
  if (reads) return { framed, chips, lines };
  const texts = framed.filter((file) => file.kind === 'text').map((file) => file.id);
  const links = files.filter((file) => texts.includes(fileKey(file))) as typeof chips;
  return { framed: framed.filter((file) => file.kind !== 'text'), chips: [...links, ...chips], lines };
};
