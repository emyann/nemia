/**
 * How the board's one file reader (`FileView`) opens a file it is handed by name, by what the api stores of it and what its bytes are,
 * as GitHub opens a file (src/lib/fileForms.ts): a picture the api serves as itself is previewed (`fileFormOf`); a file whose bytes read
 * as text is read, markdown by its name with Read and Source, any other text as its source, highlighted by its extension
 * (`languageOf`); anything else is said by its name, size and type. The media type a file was stored with is never trusted to say it is
 * text: most are stored as `application/octet-stream`. And where a name too long for its place is cut (`nameCut`): in its middle,
 * keeping its extension and the six characters before it, the head cut first.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { PictureMediaType } from 'objects';

/** How the reader opens a file: previewed as a picture, read as markdown, read as source, or said by its name, size and type alone. */
export type FileForm = 'picture' | 'markdown' | 'source' | 'other';

/**
 * A file as its form is chosen: its extension, lower case and without its dot ('' for none); the media type it is stored with (null
 * where the store says none); and whether its bytes read as text, null where they were not read (a picture, a file too large to read, a
 * file its factory no longer keeps).
 */
export type FormAsked = { readonly extension: string; readonly mediaType: string | null; readonly text: boolean | null };

/** The languages the reader's source is highlighted in, and `text` for plain numbered lines. */
export type SourceLanguage = 'css' | 'html' | 'yaml' | 'json' | 'bash' | 'diff' | 'typescript' | 'tsx' | 'markdown' | 'text';

/** A name as it is drawn cut: the head, which gives way first, and the tail, which is always drawn whole. */
export type NameCut = { readonly head: string; readonly tail: string };

/** The media types the api serves as themselves, each once: the rest it serves as `application/octet-stream`. */
const PICTURES: Record<PictureMediaType, true> = { 'image/png': true, 'image/jpeg': true, 'image/gif': true, 'image/webp': true };

/** Whether the file is stored as a picture the api serves as itself. */
const isPicture = (file: FormAsked) => Object.keys(PICTURES).some((type) => type === file.mediaType);

/** Whether the file is named as markdown. */
const markdownNamed = (file: FormAsked) => file.extension === 'md' || file.extension === 'markdown';

const fileFormOfSpec = spec<(file: FormAsked) => FileForm>({
  ensures: {
    aPictureIsPreviewed: {
      description: 'A file stored as a picture the api serves as itself is previewed',
      condition: ({ input: [file], output }) => !isPicture(file) || output === 'picture',
    },
    onlyThosePictures: {
      description: 'No other file is previewed, whatever its name says: the api serves it as bytes',
      condition: ({ input: [file], output }) => output !== 'picture' || isPicture(file),
    },
    markdownIsRead: {
      description: 'A file named .md or .markdown whose bytes read as text is read as markdown',
      condition: ({ input: [file], output }) => isPicture(file) || file.text !== true || !markdownNamed(file) || output === 'markdown',
    },
    otherTextIsSource: {
      description: 'Any other file whose bytes read as text is read as its source, whatever type it was stored with',
      condition: ({ input: [file], output }) => isPicture(file) || file.text !== true || markdownNamed(file) || output === 'source',
    },
    theRestIsSaid: {
      description: 'A file that is no such picture and whose bytes do not read as text, or were not read, is said by name, size and type',
      condition: ({ input: [file], output }) => isPicture(file) || file.text === true || output === 'other',
    },
  },
});

/** `fileFormOf`'s type, which src/lib/fileForms.ts takes. */
export type FileFormOf = Implementation<typeof fileFormOfSpec>;

/** Each extension the reader highlights, with the language it is highlighted in. */
const HIGHLIGHTED: readonly (readonly [extension: string, language: SourceLanguage])[] = [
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

const languageOfSpec = spec<(extension: string) => SourceLanguage>({
  ensures: {
    byItsExtension: {
      description: 'A file whose extension the reader highlights is highlighted in that extension’s language',
      condition: ({ input: [extension], output }) => HIGHLIGHTED.every(([named, language]) => named !== extension || output === language),
    },
    elsePlain: {
      description: 'A file of any other extension, or of none, reads as plain numbered lines',
      condition: ({ input: [extension], output }) => HIGHLIGHTED.some(([named]) => named === extension) || output === 'text',
    },
  },
});

/** `languageOf`'s type, which src/lib/fileForms.ts takes. */
export type LanguageOf = Implementation<typeof languageOfSpec>;

/** How many characters before its extension a cut name keeps. */
const KEPT_BEFORE = 6;

/** A name's extension with its dot: from its last dot to its end, where a dot stands after its first character; else none. */
const extensionOf = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot) : '';
};

const nameCutSpec = spec<(name: string) => NameCut>({
  ensures: {
    theWholeName: {
      description: 'The head and the tail together are the name, in order: nothing is lost or added',
      condition: ({ input: [name], output }) => output.head + output.tail === name,
    },
    keepsTheExtension: {
      description: 'The tail ends with the name’s extension, so a cut name still says what kind of file it is',
      condition: ({ input: [name], output }) => output.tail.endsWith(extensionOf(name)),
    },
    andSixBefore: {
      description: 'The tail keeps six characters before the extension, or the whole name where it is shorter',
      condition: ({ input: [name], output }) =>
        output.tail.length === Math.min(name.length, extensionOf(name).length + KEPT_BEFORE),
    },
  },
});

/** `nameCut`'s type, which src/lib/fileForms.ts takes. */
export type NameCutOf = Implementation<typeof nameCutSpec>;
