/**
 * How the board's file reader opens a file (`fileFormOf`, `languageOf`, `nameCut`, proved by `contracts/file-form.contract.ts`),
 * what its bytes
 * say (`textOfBytes`) and the word and glyph its row in a tree carries (`treeWordOf`). Pure.
 */
import type { PictureMediaType } from 'objects';
import type { FileFormOf, LanguageOf, NameCutOf, SourceLanguage } from '../../contracts/file-form.contract.ts';

export type { SourceLanguage } from '../../contracts/file-form.contract.ts';
import type { GlyphName } from '../parts/Glyph.tsx';

/** The most bytes of a file the board reads to know whether it is text and to show it: a larger one is said by its name, size and type. */
export const READ_MOST = 1024 * 1024;

/** The media types the api serves as themselves. */
const PICTURES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'] as const satisfies readonly PictureMediaType[];

/**
 * How a file opens: previewed, read as markdown, read as source, or said by name, size and type.
 * @public tsverify proves it through this export.
 * @param file The file's extension, stored type and whether its bytes read as text.
 */
export const fileFormOf: FileFormOf = (file) => {
  if (PICTURES.some((type) => type === file.mediaType)) return 'picture';
  if (file.text !== true) return 'other';
  if (file.extension === 'md' || file.extension === 'markdown') return 'markdown';
  return 'source';
};

/** Each extension the reader highlights, and its language. */
const HIGHLIGHTED: readonly (readonly [string, SourceLanguage])[] = [
  ['css', 'css'],
  ['html', 'html'],
  ['htm', 'html'],
  ['yaml', 'yaml'],
  ['yml', 'yaml'],
  ['json', 'json'],
  ['sh', 'bash'],
  ['bash', 'bash'],
  ['diff', 'diff'],
  ['patch', 'diff'],
  ['ts', 'typescript'],
  ['mts', 'typescript'],
  ['cts', 'typescript'],
  ['tsx', 'tsx'],
  ['md', 'markdown'],
  ['markdown', 'markdown'],
];

/**
 * The language a file of this extension is highlighted in, plain text for any other.
 * @public tsverify proves it through this export.
 * @param extension The extension, lower case, without its dot.
 */
export const languageOf: LanguageOf = (extension) => {
  for (const [named, language] of HIGHLIGHTED) if (named === extension) return language;
  return 'text';
};

/**
 * A name cut for a place too small for it: its extension and the six characters before it are the tail, drawn whole.
 * @public tsverify proves it through this export.
 * @param name The file's name.
 * @param extension Its extension with its dot (`dottedExtensionOf`), which `name` ends with.
 */
export const nameCut: NameCutOf = (name, extension) => {
  const cut = name.length > extension.length + 6 ? name.length - extension.length - 6 : 0;
  return { head: name.slice(0, cut), tail: name.slice(cut) };
};

/**
 * A name's extension with its dot: from its last dot to its end, where a dot stands after its first character; else none. Of a path, its
 * last part's alone, so a dot in a folder's name is no extension.
 * @param name The file's name, or its path.
 */
export const dottedExtensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > name.lastIndexOf('/') + 1 ? name.slice(dot) : '';
};

/**
 * A name's extension, lower case and without its dot; none for a name with no dot after its first character.
 * @param name The file's name, or its path.
 */
export const extensionOf = (name: string) => dottedExtensionOf(name).slice(1).toLowerCase();

/**
 * A file's bytes as text: null where they hold a NUL byte or are not UTF-8, a leading byte order mark taken off.
 * @param bytes The file's bytes.
 */
export const textOfBytes = (bytes: Uint8Array) => {
  if (bytes.includes(0)) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return null;
  }
};

/** What a tree's row for a file says: its glyph and one word. */
type TreeWord = { glyph: GlyphName; word: string };

/**
 * The glyph and word of a file's row in a tree, from its name and stored type alone: a picture, markdown, a file the reader highlights or
 * plain text as code, anything else as a file.
 * @param name The file's name.
 * @param mediaType The type it is stored with, if the store says one.
 */
export const treeWordOf = (name: string, mediaType: string | null) => {
  const extension = extensionOf(name);
  const form = fileFormOf({ extension, mediaType, text: null });
  const word: TreeWord =
    form === 'picture'
      ? { glyph: 'picture', word: 'picture' }
      : extension === 'md' || extension === 'markdown'
        ? { glyph: 'doc', word: 'markdown' }
        : languageOf(extension) !== 'text' || ['txt', 'log', 'csv'].includes(extension)
          ? { glyph: 'code', word: 'text' }
          : { glyph: 'doc', word: 'file' };
  return word;
};
