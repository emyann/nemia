/**
 * The content runs froze (`frozen/<hex>`), read by its digest, and the layout of a run's frozen folders before the frozen store
 * (`frozen.store.ts`), which the conversions (`converted.verb.ts`, `home-converted.verb.ts`) read and move aside and nothing else does: a
 * run held its own copy of its factory's home under `runs/<id>/home/<hex>`, and its own copies under `runs/<id>/workflow/<hex>`,
 * `carried/<hex>`, `dependencies` and `agents/<step>`. A folder of a run holding one of them is due; its content is read as files to keep,
 * and once its record names the content in the store its folders are moved under `imported/frozen/<id>/`, which the operator removes.
 * Nothing here deletes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { workflowFilesOf } from '../frozen/files.store.ts';
import { formerHomeOf, frozenDir, runsDir } from './paths.store.ts';

/** The names of a folder of skills kept in the store: the digest of the content that holds it, and the folder's path in it. */
export type SkillsKept = { readonly hex: string; readonly folder: string };

/**
 * The files of the content kept under `hex`, undefined where the store holds none.
 * @param home The store's root.
 * @param hex The content's digest.
 */
export const frozenFilesOf = (home: string, hex: string) =>
  fs.statSync(frozenDir(home, hex), { throwIfNoEntry: false })?.isDirectory() ? workflowFilesOf(frozenDir(home, hex)) : undefined;

/**
 * The text of one file of the content kept under `hex`; throws, naming the path, where it is not there.
 * @param home The store's root.
 * @param hex The content's digest.
 * @param file The file's path in the content.
 */
export const frozenText = (home: string, hex: string, file: string) => fs.readFileSync(path.join(frozenDir(home, hex), file), 'utf8');

/**
 * Where the first of the kept folders that holds `skill` has its SKILL.md, undefined where none does.
 * @param home The store's root.
 * @param kept The folders of skills, in the order they are looked in.
 * @param skill The skill's bare name.
 */
export const frozenSkillAt = (home: string, kept: readonly SkillsKept[], skill: string) =>
  kept.map(({ hex, folder }) => path.join(frozenDir(home, hex), folder, skill, 'SKILL.md')).find((file) => fs.existsSync(file));

/**
 * The text of that SKILL.md (`frozenSkillAt`), undefined where none of the folders holds the skill.
 * @param home The store's root.
 * @param kept The folders of skills, in the order they are looked in.
 * @param skill The skill's bare name.
 */
export const frozenSkillText = (home: string, kept: readonly SkillsKept[], skill: string) => {
  const file = frozenSkillAt(home, kept, skill);
  return file === undefined ? undefined : fs.readFileSync(file, 'utf8');
};

/**
 * A folder of the run `id` under `runs/`, the only way this file names one: what the conversion reads and moves.
 * @param home The store's root.
 * @param id The run's id.
 * @param parts The names under the run's folder.
 */
const runFolder = (home: string, id: string, ...parts: string[]) => path.join(runsDir(home), id, ...parts);

/**
 * The names under `runs/` of the runs holding a `home/` folder of their own, read one directory entry at a time and never listed whole.
 * @param home The store's root.
 */
export function* formerHomeRunsOf(home: string) {
  let dir: fs.Dir;
  try {
    dir = fs.opendirSync(runFolder(home, '.'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  try {
    for (let entry = dir.readSync(); entry !== null; entry = dir.readSync())
      if (entry.isDirectory() && formerHomeThere(home, entry.name)) yield entry.name;
  } finally {
    dir.closeSync();
  }
}

/**
 * Moves the run's own `home/` folder under `imported/frozen/<id>/home`, never over a folder there (a name taken gets `.2`, `.3`, …).
 * Answers whether a folder was moved.
 * @param home The store's root.
 * @param id The run's id.
 */
export function formerHomeMovedAside(home: string, id: string) {
  const from = formerHomeOf(home, id);
  if (!formerHomeThere(home, id)) return false;
  const base = path.join(home, 'imported', 'frozen', id, 'home');
  fs.mkdirSync(path.dirname(base), { recursive: true });
  let to = base;
  for (let k = 2; fs.existsSync(to); k++) to = `${base}.${k}`;
  fs.renameSync(from, to);
  return true;
}

/**
 * Whether the run still holds a `home/` folder of its own.
 * @param home The store's root.
 * @param id The run's id.
 */
export const formerHomeThere = (home: string, id: string) =>
  fs.statSync(formerHomeOf(home, id), { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * The files of the run's own copy of its home under the digest `hex`, undefined where the run holds none.
 * @param home The store's root.
 * @param id The run's id.
 * @param hex The digest its record names.
 */
export const formerHomeFilesOf = (home: string, id: string, hex: string) =>
  fs.statSync(formerHomeOf(home, id, hex), { throwIfNoEntry: false })?.isDirectory()
    ? workflowFilesOf(formerHomeOf(home, id, hex))
    : undefined;

/** The folders of a run's own under `runs/<id>/` the frozen store replaced. */
const FORMER_FOLDERS = ['workflow', 'carried', 'dependencies', 'agents'] as const;

/**
 * The names under `runs/` of the runs holding a folder of the former layout, read one directory entry at a time and never listed whole.
 * @param home The store's root.
 */
export function* formerRunsOf(home: string) {
  let dir: fs.Dir;
  try {
    dir = fs.opendirSync(runFolder(home, '.'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  try {
    for (let entry = dir.readSync(); entry !== null; entry = dir.readSync())
      if (entry.isDirectory() && formerFoldersOf(home, entry.name).length > 0) yield entry.name;
  } finally {
    dir.closeSync();
  }
}

/**
 * The folders of the former layout the run `id` still holds.
 * @param home The store's root.
 * @param id The run's id.
 */
export const formerFoldersOf = (home: string, id: string) =>
  FORMER_FOLDERS.filter((name) => fs.statSync(runFolder(home, id, name), { throwIfNoEntry: false })?.isDirectory() === true);

/**
 * The files of the run's former copy of its workflow (`kind` `workflow`) or carried folder (`carried`) under the digest `hex`, or its
 * dependencies' plugin (`dependencies`); undefined where the run holds none.
 * @param home The store's root.
 * @param id The run's id.
 * @param kind Which folder.
 * @param hex The digest the record names, for `workflow` and `carried`.
 */
export function formerFilesOf(home: string, id: string, kind: 'workflow' | 'carried' | 'dependencies', hex?: string) {
  const at = runFolder(home, id, kind, ...(kind === 'dependencies' || hex === undefined ? [] : [hex]));
  return fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ? workflowFilesOf(at) : undefined;
}

/**
 * The files of each step's former rendered agent folder, by step name, sorted.
 * @param home The store's root.
 * @param id The run's id.
 */
export function formerAgentsOf(home: string, id: string) {
  const dir = runFolder(home, id, 'agents');
  const names = fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? fs.readdirSync(dir).sort() : [];
  return names
    .filter((name) => fs.statSync(path.join(dir, name)).isDirectory())
    .map((name) => [name, workflowFilesOf(path.join(dir, name))] as const);
}

/**
 * Moves the run's folders of the former layout under `imported/frozen/<id>/`, never over a folder there (a name taken gets `.2`, `.3`, …).
 * Answers the folders moved.
 * @param home The store's root.
 * @param id The run's id.
 */
export function formerMovedAside(home: string, id: string) {
  const moved: string[] = [];
  for (const name of formerFoldersOf(home, id)) {
    const base = path.join(home, 'imported', 'frozen', id, name);
    fs.mkdirSync(path.dirname(base), { recursive: true });
    let to = base;
    for (let k = 2; fs.existsSync(to); k++) to = `${base}.${k}`;
    fs.renameSync(runFolder(home, id, name), to);
    moved.push(name);
  }
  return moved;
}
