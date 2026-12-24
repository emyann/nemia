/**
 * The rules of a template's place and names, pure: where a template is read from (`templateSourceRefusal`), what names one
 * (`templateNameRefusal`), what is a path in its folder (`treePathRefusal`), and a problem of one (`Problem`). The model's checks
 * (`templates.model.ts`) take them.
 */
import path from 'node:path';
import type { TemplateGiven } from 'objects';
import { SKILL_NAME } from '../../keys/index.ts';

/**
 * Why `source` names no template's place: a path that is not absolute, or not as `path.resolve` writes it.
 * @param source The template's place as recorded.
 */
export const templateSourceRefusal = (source: string) =>
  path.isAbsolute(source) && path.resolve(source) === source
    ? null
    : `${JSON.stringify(source)} is no template's place: name its folder or archive by its whole path, ${path.resolve(source)}.`;

/**
 * Why `name` names no template: a template is named by its folder, lowercase words joined by dashes (`SKILL_NAME`).
 * @param name The name given.
 */
export const templateNameRefusal = (name: string) =>
  SKILL_NAME.test(name)
    ? null
    : `a template is named by its folder, and ${name} is not a name: lowercase words joined by dashes. Name another folder.`;

/**
 * Why `at` is no path in a template's folder: absolute, with a backslash, or a part empty, `.` or `..`.
 * @param at The path asked of.
 */
export const treePathRefusal = (at: string) =>
  at.startsWith('/') || at.includes('\\') || at.split('/').some((part) => part === '' || part === '.' || part === '..')
    ? `${at} is no path in a template's folder: write parts joined by /, none empty, . or .., never absolute.`
    : null;

/**
 * A problem of a template: its file, the line and column it stands on where it is in a document, the words, and the add-on it is about,
 * where it is one's.
 */
export type Problem = { file: string; line?: number; col?: number; message: string; addOn?: string };

/**
 * A `--template` as a person gives it, as a factory records it: a template's name (`templateNameRefusal` takes it) is a builtin template,
 * kept as the name and resolved on every read (`templatePlace`); anything else is a folder or archive, resolved from the working
 * directory, but `<name>@<catalog>`, a package a catalog lists, kept as typed. A folder whose name is a template's is named as a path,
 * `./<name>`.
 * @param given The `--template` word as typed.
 */
export const sourceGiven = (given: string) =>
  templateNameRefusal(given) === null || catalogNamed(given) !== undefined ? given : path.resolve(given);

/**
 * A package named by its catalog, `<name>@<catalog>`, or a block, `<kind>/<name>@<catalog>`: each a name of lowercase words joined by
 * dashes, the catalog's with dots too.
 */
const FROM_CATALOG = /^(?:(workflow|agent|skill)\/)?([a-z0-9][a-z0-9-]*)@([a-z0-9][a-z0-9._-]*)$/;

/** The kinds of block a catalog lists beside its add-ons, as `--block` names them. */
export type BlockKind = 'workflow' | 'agent' | 'skill';

/**
 * The package's name and its catalog's where `given` names one by its catalog, `<name>@<catalog>`, with the block's kind where it names
 * a block, `<kind>/<name>@<catalog>`; undefined for any other source.
 * @param given The source as typed.
 */
export const catalogNamed = (given: string) => {
  const [, block, name, catalog] = FROM_CATALOG.exec(given) ?? [];
  if (name === undefined || catalog === undefined) return undefined;
  return { name, catalog, ...(block === undefined ? {} : { block: block as BlockKind }) } satisfies {
    name: string;
    catalog: string;
    block?: BlockKind;
  };
};

/**
 * A recorded source as a request gives it: a builtin's name, or a catalog's package or block, by its name, anything else by its path on
 * the machine that recorded it.
 * @param source The source as recorded.
 */
export const givenOf = (source: string) =>
  (templateNameRefusal(source) === null || catalogNamed(source) !== undefined
    ? { name: source }
    : { path: source }) satisfies TemplateGiven as TemplateGiven;

/**
 * The name a recorded source fixes with no read of it: a builtin template's is the name it is recorded by; a folder's or an archive's is
 * read off it (an archive's is the top folder inside it), so none is said where it cannot be read.
 * @param source The template's source as recorded.
 */
export const nameOfSource = (source: string) => {
  const named = catalogNamed(source);
  if (named !== undefined) return named.block === undefined ? named.name : undefined;
  return (templateNameRefusal(source) === null ? source : undefined) satisfies string | undefined;
};

/**
 * Whether a recorded source is a builtin template's: a name, and none a catalog lists.
 * @param source The template's source as recorded.
 */
export const isBuiltinSource = (source: string) => catalogNamed(source) === undefined && templateNameRefusal(source) === null;

/**
 * The folder a recorded source is read from, for a line that cannot fail: a name's folder in `builtins`, a path as it is.
 * @param source The template's source as recorded.
 * @param builtins The folder of builtin templates.
 */
export const builtinPlace = (source: string, builtins: string) =>
  templateNameRefusal(source) === null ? path.join(builtins, source) : source;
