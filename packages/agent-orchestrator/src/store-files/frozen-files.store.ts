/**
 * The content runs froze (`frozen/<hex>`), written, read, moved aside and removed by its digest: `frozen.store.ts` keeps its records and
 * decides what goes, and no other caller writes here. A run's factory's home (`runHomeAt`) is read here too: its skills and where it
 * really is. And the layout of a run's frozen folders before the frozen store, which the conversions (`converted.verb.ts`,
 * `home-converted.verb.ts`) read and move aside and nothing else does: a run held its own copy of its factory's home under
 * `runs/<id>/home/<hex>`, and its own copies under `runs/<id>/workflow/<hex>`, `carried/<hex>`, `dependencies` and
 * `agents/<step>`. A folder of a run holding one of them is due; its content is read as files to keep,
 * and once its record names the content in the store its folders are moved under `imported/frozen/<id>/`, which the operator removes.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { workflowFilesOf, type WorkflowFile } from '../frozen/files.store.ts';
import type { Run } from '../record/record.ts';
import { projectSkillFilesIn, projectSkillsIn } from '../skills/listed.store.ts';
import { formerHomeOf, frozenDir, runHomeAt, runsDir } from './paths.store.ts';

/** The directories under `dir` and `dir` itself, deepest first. */
const directoriesUnder = (dir: string) =>
  [
    dir,
    ...fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(e.parentPath, e.name)),
  ].sort((a, b) => b.split(path.sep).length - a.split(path.sep).length);

/** Gives write back to every directory under `dir` and to `dir`, so what holds it can be removed: content is kept read-only. */
function writable(dir: string) {
  let found: string[];
  try {
    found = directoriesUnder(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const each of found.reverse()) fs.chmodSync(each, 0o755);
}

/**
 * Writes `files`, a folder as read, as the content `hex`; one already there is kept as it is and not written again. Written into a
 * sibling folder and renamed into place, each file and, last, each directory with its write bits cleared; the sibling is removed where a
 * write fails, and the error thrown unless the content is there by then.
 * @param home The store's root.
 * @param hex The digest of `files` (`workflowFilesDigest`).
 * @param files The folder's files, sorted by path (`workflowFilesOf`).
 */
export function contentKept(home: string, hex: string, files: readonly WorkflowFile[]) {
  const target = frozenDir(home, hex);
  if (fs.existsSync(target)) return;
  fs.mkdirSync(frozenDir(home), { recursive: true });
  const temp = fs.mkdtempSync(path.join(frozenDir(home), `.${hex.slice(0, 12)}-`));
  try {
    for (const file of files) {
      const to = path.join(temp, ...file.path.split('/'));
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, file.bytes);
      fs.chmodSync(to, file.mode & 0o555);
    }
    for (const dir of directoriesUnder(temp)) fs.chmodSync(dir, 0o555);
    fs.renameSync(temp, target);
  } catch (err) {
    writable(temp);
    fs.rmSync(temp, { recursive: true, force: true });
    if (!fs.existsSync(target)) throw err;
  }
}

/**
 * Whether the folder of the content `hex` is there.
 * @param home The store's root.
 * @param hex The content's digest.
 */
export const contentThere = (home: string, hex: string) =>
  fs.statSync(frozenDir(home, hex), { throwIfNoEntry: false })?.isDirectory() === true;

/** A content's folder name: its digest, 64 hexadecimal digits. */
const CONTENT = /^[0-9a-f]{64}$/;

/** A folder a write left half done: a sibling of its content, `.<hex12>-<random>`. */
const HALF_WRITTEN = /^\.[0-9a-f]{12}-/;

/** A folder moved aside (`movedAside`). */
const ASIDE = '.gone-';

/** What an entry of `frozen/` is by its name: content, a folder a write left half done, one moved aside, or none of the store's. */
export type FrozenEntry = { readonly name: string; readonly kind: 'content' | 'half' | 'aside' | 'other' };

/** The kind of the entry `name` of `frozen/`. */
const kindOf = (name: string) =>
  (name.startsWith(ASIDE)
    ? 'aside'
    : CONTENT.test(name)
      ? 'content'
      : HALF_WRITTEN.test(name)
        ? 'half'
        : 'other') satisfies FrozenEntry['kind'];

/**
 * Each entry of `frozen/` and what it is, none where the folder is not there.
 * @param home The store's root.
 */
export const frozenEntries = (home: string) => {
  try {
    return fs.readdirSync(frozenDir(home)).map((name) => ({ name, kind: kindOf(name) })) satisfies FrozenEntry[];
  } catch {
    return [];
  }
};

/**
 * When an entry of `frozen/` was last written, in milliseconds; undefined where it is not there.
 * @param home The store's root.
 * @param name The entry's name.
 */
export const entryWrittenAt = (home: string, name: string) =>
  fs.statSync(path.join(frozenDir(home), name), { throwIfNoEntry: false })?.mtimeMs;

/**
 * Moves the folder of the content `hex` aside to a name of its own beside it and answers that name; undefined where it is not there.
 * @param home The store's root.
 * @param hex The content's digest.
 */
export function movedAside(home: string, hex: string) {
  const name = `${ASIDE}${hex}-${randomBytes(6).toString('hex')}`;
  try {
    fs.renameSync(frozenDir(home, hex), path.join(frozenDir(home), name));
    return name;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

/**
 * Removes entries of `frozen/` off the event loop, whatever they hold: folders moved aside, and those a write left half done.
 * @param home The store's root.
 * @param names The entries' names.
 */
export const asideRemoved = (home: string, names: readonly string[]) =>
  Promise.all(
    names.map(async (name) => {
      const dir = path.join(frozenDir(home), name);
      writable(dir);
      await fs.promises.rm(dir, { recursive: true, force: true });
    }),
  );

/**
 * The names in a folder of the content `hex`, sorted; none where the folder is not there.
 * @param home The store's root.
 * @param hex The content's digest.
 * @param folder The folder's path in the content.
 */
export const contentNames = (home: string, hex: string, folder: string) => {
  const dir = path.join(frozenDir(home, hex), folder);
  return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
};

/** What of a run says where its home is. */
type HomeOf = Pick<Run, 'id' | 'frozenHome' | 'homeFiles'>;

/**
 * The names of the skills a harness lists of a run's home, sorted (`projectSkillsIn`); none where the run froze no home.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 */
export const homeSkills = (home: string, run: HomeOf) => {
  const at = runHomeAt(home, run);
  return at === undefined ? [] : projectSkillsIn(at);
};

/**
 * Each skill a harness lists of a run's home and the text of its SKILL.md, sorted by name; none where the run froze no home.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 */
export const homeSkillTexts = (home: string, run: HomeOf) => {
  const at = runHomeAt(home, run);
  if (at === undefined) return [];
  return [...projectSkillFilesIn(at)]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([skill, file]) => ({ skill, text: fs.readFileSync(file, 'utf8') }));
};

/**
 * Where a run's home has the SKILL.md of `skill`, undefined where it does not, or the run froze no home.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 * @param folder The folder a harness reads skills from, by the names on the way to it from the home.
 * @param skill The skill's bare name.
 */
export const homeSkillAt = (home: string, run: HomeOf, folder: readonly string[], skill: string) => {
  const at = runHomeAt(home, run);
  const file = at === undefined ? undefined : path.join(at, ...folder, skill, 'SKILL.md');
  return file !== undefined && fs.existsSync(file) ? file : undefined;
};

/**
 * The text of that SKILL.md (`homeSkillAt`), undefined where the home has none.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 * @param folder The folder a harness reads skills from, by the names on the way to it from the home.
 * @param skill The skill's bare name.
 */
export const homeSkillText = (home: string, run: HomeOf, folder: readonly string[], skill: string) => {
  const file = homeSkillAt(home, run, folder, skill);
  return file === undefined ? undefined : fs.readFileSync(file, 'utf8');
};

/** `dir` with its links resolved, as a session sees its own folder, where it is there; else as given. */
const realOr = (dir: string) => {
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
};

/**
 * Where a run's home really is, every link followed, or its path as written where it does not resolve; undefined where it froze none.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 */
export const runHomeReal = (home: string, run: HomeOf) => {
  const at = runHomeAt(home, run);
  return at === undefined ? undefined : realOr(at);
};

/**
 * Where a run's own `home/` folder of before the store kept homes really is, or its path as written where it does not resolve.
 * @param home The store's root.
 * @param id The run's id.
 */
export const formerHomeReal = (home: string, id: string) => realOr(formerHomeOf(home, id));

/**
 * Where the folder of all frozen content really is, or its path as written where it does not resolve.
 * @param home The store's root.
 */
export const frozenReal = (home: string) => realOr(frozenDir(home));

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
