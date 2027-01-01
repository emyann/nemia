/**
 * The content runs froze (`frozen/<hex>`), written, read, moved aside and removed by its digest: `frozen.store.ts` keeps its records and
 * decides what goes, and no other caller writes here. A run's factory's home (`runHomeAt`) is read here too: its skills and where it
 * really is.
 */
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { WorkflowFile } from '../frozen/files.store.ts';
import type { Run } from '../record/record.ts';
import { projectSkillFilesIn, projectSkillsIn } from '../skills/listed.store.ts';
import { frozenDir, runHomeAt } from './paths.store.ts';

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
type HomeOf = Pick<Run, 'frozenHome'>;

/**
 * The names of the skills a harness lists of a run's home, sorted (`projectSkillsIn`); none where the run froze no home.
 * @param home The store's root.
 * @param run The run, by the digest of its home.
 */
export const homeSkills = (home: string, run: HomeOf) => {
  const at = runHomeAt(home, run);
  return at === undefined ? [] : projectSkillsIn(at);
};

/**
 * Each skill a harness lists of a run's home and the text of its SKILL.md, sorted by name; none where the run froze no home.
 * @param home The store's root.
 * @param run The run, by the digest of its home.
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
 * @param run The run, by the digest of its home.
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
 * @param run The run, by the digest of its home.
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
 * @param run The run, by the digest of its home.
 */
export const runHomeReal = (home: string, run: HomeOf) => {
  const at = runHomeAt(home, run);
  return at === undefined ? undefined : realOr(at);
};

/**
 * Where the folder of all frozen content really is, or its path as written where it does not resolve.
 * @param home The store's root.
 */
export const frozenReal = (home: string) => realOr(frozenDir(home));

/** The names of a folder of skills kept in the store: the digest of the content that holds it, and the folder's path in it. */
export type SkillsKept = { readonly hex: string; readonly folder: string };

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
