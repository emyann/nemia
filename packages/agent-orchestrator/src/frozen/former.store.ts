/**
 * The layout of a run's frozen folders before the frozen store (`frozen.store.ts`), which the conversions (`converted.verb.ts`,
 * `home-converted.verb.ts`) read and move aside, and the readers of a run's own copy of its home (`runHomeAt`) read, and nothing else
 * does: a run held its own copy of its factory's home under `runs/<id>/home/<hex>` and a run held its own copies under
 * `runs/<id>/workflow/<hex>`, `carried/<hex>`, `dependencies` and
 * `agents/<step>`. A folder of a run holding one of them is due; its content is read as files to keep, and once its record names
 * the content
 * in the store its folders are moved under `imported/frozen/<id>/`, which the operator removes. Nothing here deletes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runsDir } from '../store-files/paths.store.ts';
import { workflowFilesOf } from './files.store.ts';

/**
 * A folder of the run `id` under `runs/`, the only way this file names one: what the conversion reads and moves.
 * @param home The store's root.
 * @param id The run's id.
 * @param parts The names under the run's folder.
 */
const runFolder = (home: string, id: string, ...parts: string[]) => path.join(runsDir(home), id, ...parts);

/**
 * The run's own copy of its factory's home under `runs/<id>/home`, and with `hex` the one copy under that digest (`Run.homeFiles`): the
 * folder each local session of a run started before the home was kept in the store starts in.
 * @param home The store's root.
 * @param id The run's id.
 * @param hex The digest of one copy, or undefined for the folder of every copy.
 */
export const formerHomeOf = (home: string, id: string, hex?: string) => runFolder(home, id, 'home', ...(hex === undefined ? [] : [hex]));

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
      if (entry.isDirectory() && fs.statSync(formerHomeOf(home, entry.name), { throwIfNoEntry: false })?.isDirectory() === true)
        yield entry.name;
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
  if (fs.statSync(from, { throwIfNoEntry: false })?.isDirectory() !== true) return false;
  const base = path.join(home, 'imported', 'frozen', id, 'home');
  fs.mkdirSync(path.dirname(base), { recursive: true });
  let to = base;
  for (let k = 2; fs.existsSync(to); k++) to = `${base}.${k}`;
  fs.renameSync(from, to);
  return true;
}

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
