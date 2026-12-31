/**
 * The files of a step as the api serves them, made of what is known of each: the paths a closeout named (`filesNamed`), each laid with what
 * its row says (`filesHeld`), and a file of a page of its folder (`fileHeld`). Pure: what is there is the store's to say.
 */
import path from 'node:path';
import type { ArtifactKind, BeforeFrom, ProductState } from 'objects';
import { artifactPlace, isFilePath } from '../artifacts/artifacts.ts';
import type { Closeout } from '../closeout/index.ts';
import type { Run } from '../record/record.ts';
import { goneAs } from '../store-files/index.ts';
import { typeOf } from '../resource/index.ts';

/**
 * What a closeout says of a file it named beside its path: its sentence, and its before, `from` and `url` with it only where a read paired
 * the files (`filesPaired`, file-before/file-before.store.ts), which lays `beforeOf` too, the after's path from the step's folder.
 */
type SaidOfFile = { says?: string; before?: { path: string; from: BeforeFrom; url: string } | { path: string }; beforeOf?: string };

/**
 * A file a closeout named, or one of a step's files folder. One the folder holds, at its top or beneath it, is its path there as its
 * `name`, its kind and its size, and where the api serves it (`kept`); one whose bytes are gone says which it is, `removed` or `lost`, its
 * size null where it was never seen. Anything else is the path as the closeout gave it: a file nothing is said of, one reached through a
 * link, or an absolute path anywhere else.
 */
export type StepArtifact = SaidOfFile &
  (
    | { path: string; relativePath?: string }
    | { path: string; relativePath?: string; state: 'kept'; name: string; url: string; kind: ArtifactKind; size: number }
    | { path: string; relativePath?: string; state: Exclude<ProductState, 'kept'>; name: string; kind: ArtifactKind; size: number | null }
  );

/** A value a closeout handed on, by its name: `link` is the value where it is an http(s) address the board may link to, else null. */
export type StepValue = { name: string; value: string; link: string | null };

/** A file of a step's files folder as its row says it, by its path from the folder. */
type FileRow = { readonly path: string; readonly state: ProductState; readonly size: number | null };

/**
 * A value a closeout handed on, as the board shows it (`StepValue`): linked only where the value is a whole URL whose protocol is
 * `http:` or `https:`, so a `javascript:` value, or text that is no URL, is shown and never followed.
 * @param v The value's name and its text, as the closeout handed it on.
 */
export function valueOf(v: { name: string; value: string }) {
  let link: string | null = null;
  try {
    const url = new URL(v.value.trim());
    if (url.protocol === 'http:' || url.protocol === 'https:') link = url.href;
  } catch {
    link = null;
  }
  return { name: v.name, value: v.value, link };
}

/**
 * Where the api serves the file at `rel` under a step's folder: the files route, then the path encoded whole as one segment, its `/` as
 * `%2F`, as the route takes it, and `?from=folder` for a folder step's own folder (`files`; the step's files directory, `artifacts`, is
 * what the route reads where none is said).
 * @param run The run, by its id.
 * @param step The step's name.
 * @param route The folder the file is read from.
 * @param rel The file's path under it.
 */
export const urlOf = (run: Pick<Run, 'id'>, step: string, route: 'files' | 'artifacts', rel: string) =>
  `/api/runs/${encodeURIComponent(run.id)}/steps/${encodeURIComponent(step)}/files/${encodeURIComponent(rel)}${route === 'files' ? '?from=folder' : ''}`;

/**
 * The path under a step's files folder of a file its closeout named: an absolute path there, or one from the workspace root, at which the
 * run collected it. Undefined for any other, which is not looked for there (`artifactPlace`).
 * @param file The path the closeout named.
 * @param dir The step's files folder.
 */
export const nameUnder = (file: string, dir: string) => {
  const place = artifactPlace(file, dir);
  if (place === 'workspace') return path.normalize(file).split(path.sep).join('/');
  return place === 'files' ? path.relative(path.resolve(dir), path.resolve(file)).split(path.sep).join('/') : undefined;
};

/** The path from a folder run's own folder of an absolute path a closeout named inside it; none for any other. */
const relativeTo = (work: string | null, file: string) => {
  if (work === null || !path.isAbsolute(file)) return {};
  const within = path.relative(path.resolve(work), path.resolve(file));
  if (!within || within === '..' || within.startsWith(`..${path.sep}`) || path.isAbsolute(within)) return {};
  return { relativePath: within };
};

/**
 * The files a step's closeout named, in its order: each its path, that path from the step's folder where it is under it, and the sentence
 * and the before its step said, the before by its path alone. What is known of each is laid by `filesHeld`.
 * @param dir The step's files folder.
 * @param closeout The step's closeout, whose files are read.
 * @param work The folder the step of a folder run works in, whose files a closeout names by absolute path; null for a repository run's.
 */
export const filesNamed = (dir: string, closeout: Pick<Closeout, 'artifacts'>, work: string | null) =>
  closeout.artifacts.map(({ path: file, says, before }) => {
    const name = nameUnder(file, dir);
    const outside = name === undefined && artifactPlace(file, dir) === 'outside';
    return {
      path: file,
      ...(name === undefined ? {} : { relativePath: name }),
      ...(outside ? relativeTo(work, file) : {}),
      ...(says === undefined ? {} : { says }),
      ...(before === undefined ? {} : { before: { path: before } }),
    };
  }) satisfies StepArtifact[] as StepArtifact[];

/** What a row says of its file; nothing for one that is there at a path the route does not take. */
const saidByRow = (run: Pick<Run, 'id'>, step: string, { path: name, state, size }: FileRow) => {
  const { kind } = typeOf(name);
  const gone = goneAs(state);
  if (gone !== null) return { state: gone, name, kind, size };
  return isFilePath(name) ? { state: 'kept' as const, name, url: urlOf(run, step, 'artifacts', name), kind, size: size ?? 0 } : {};
};

/**
 * `files` as `filesNamed` gives them, each with what its row says laid on it: one with no row stays its path alone, and so does one named
 * from the workspace that Nemia never saw in the folder (no size), which may be on the branch alone.
 * @param run The run, by its id.
 * @param step The step's name.
 * @param dir The step's files folder.
 * @param files The files a closeout named.
 * @param rows The rows of the step's folder, by path.
 */
export const filesHeld = (
  run: Pick<Run, 'id'>,
  step: string,
  dir: string,
  files: readonly StepArtifact[],
  rows: ReadonlyMap<string, FileRow>,
) =>
  files.map((file) => {
    const row = rows.get(nameUnder(file.path, dir) ?? '');
    const unseen = row?.size === null && artifactPlace(file.path, dir) === 'workspace';
    return row === undefined || unseen ? file : { ...file, ...saidByRow(run, step, row) };
  }) satisfies StepArtifact[];

/**
 * A file of a step's files folder, named or not, as the api serves it.
 * @param run The run, by its id.
 * @param step The step's name.
 * @param dir The step's files folder.
 * @param row What its row says of it.
 */
export const fileHeld = (run: Pick<Run, 'id'>, step: string, dir: string, row: FileRow) =>
  ({ path: path.join(dir, row.path), relativePath: row.path, ...saidByRow(run, step, row) }) satisfies StepArtifact as StepArtifact;
