/**
 * What the store keeps of a run beside its steps' files: the inputs and the cards a start copies in (`runs/<id>/inputs`), the folder a
 * step of a folder run works in (`runs/<id>/work/<step>`) and what is copied into it, the cache its walled commands keep, and the folder
 * its worktrees are in (`worktrees/<id>`), with `worktrees/.clearing`, where a `node_modules` waits to be removed. And where the folders
 * every run and every card are in really are, for a path told by its real one. Each function takes the store's root and the run's
 * names; a source it copies from is a person's file or a folder a step worked in, which its caller read. Beside them, the cache a clone's
 * installs keep, and the markdown files of the inbox, each listed, looked for, read and written by its path from the inbox.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileReads } from '../file-reads/file-reads.store.ts';
import type { Run } from '../record/record.ts';
import { Conflict } from '../refusal/refusal.ts';
import { GIVEN } from '../workspace/index.ts';
import { resolved } from '../real-path/real-path.store.ts';
import { markdownIn } from '../frontmatter/markdown.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { artifactsDir, cardsDir, cloneCache, inboxDir, inputsDir, runCache, runsDir, workRoot } from './paths.store.ts';

/** The run whose files they are. */
type Of = Pick<Run, 'id'>;

/** A file to copy in: the name it takes, and where it is now. */
type Source = { readonly name: string; readonly source: string };

/**
 * Whether anything is at a run's folder, a link followed.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runFolderThere = (home: string, id: string) => fs.existsSync(path.join(runsDir(home), id));

/**
 * The files given to a run copied into its `inputs/`, and the text of each card handed to it written in its `cards/` as `<name>.md`, each
 * exclusively: never over one that is there. Throws what the filesystem said where one cannot be.
 * @param home The store's root folder.
 * @param run The run.
 * @param inputs The files, each by the name it takes.
 * @param cards The text of each card, by its name.
 */
export const inputsCopied = (home: string, run: Of, inputs: readonly Source[], cards: ReadonlyMap<string, string>) => {
  const dir = inputsDir(home, run);
  fs.mkdirSync(dir, { recursive: true });
  for (const { name, source } of inputs) fs.copyFileSync(source, path.join(dir, name), fs.constants.COPYFILE_EXCL);
  if (cards.size) fs.mkdirSync(cardsDir(home, run));
  for (const [name, text] of cards) fs.writeFileSync(path.join(cardsDir(home, run), `${name}.md`), text, { flag: 'wx' });
};

/**
 * The text of each card handed to a run: none where it was handed none.
 * @param home The store's root folder.
 * @param run The run.
 */
export const cardTexts = (home: string, run: Of) => {
  const dir = cardsDir(home, run);
  return fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => fs.readFileSync(path.join(dir, name), 'utf8')) : [];
};

/**
 * Where the inbox really is, every link followed; its path as it is written where it does not resolve.
 * @param home The store's root folder.
 */
export const inboxReal = (home: string) => {
  try {
    return fs.realpathSync(inboxDir(home));
  } catch {
    return inboxDir(home);
  }
};

/**
 * Every `*.md` file under the inbox, in order (`markdownIn`): none where the inbox is not a folder.
 * @param home The store's root folder.
 */
export const inboxMarkdown = (home: string) => {
  const inbox = inboxDir(home);
  return fs.existsSync(inbox) && isDirectory(inbox) ? markdownIn(inbox) : [];
};

/**
 * How many Markdown files are directly in the inbox's folder, where a person may have put them for cards, which no reader takes up. Those
 * in a folder of it are the steps of a workflow a card may name.
 * @param home The store's root folder.
 */
export const inboxLoose = (home: string) => {
  const inbox = inboxDir(home);
  if (!fs.existsSync(inbox) || !isDirectory(inbox)) return 0;
  return fs.readdirSync(inbox, { withFileTypes: true }).filter((entry) => entry.isFile() && entry.name.endsWith('.md')).length;
};

/**
 * Whether anything is at a path from the inbox, a link followed.
 * @param home The store's root folder.
 * @param file The file's path from the inbox.
 */
export const inboxFileThere = (home: string, file: string) => fs.existsSync(path.join(inboxDir(home), file));

/**
 * The text of a file of the inbox; throws what the filesystem said where it is gone.
 * @param home The store's root folder.
 * @param file The file's path from the inbox.
 */
export const inboxFileText = (home: string, file: string) => fs.readFileSync(path.join(inboxDir(home), file), 'utf8');

/**
 * A text written whole over a file of the inbox (`writeWhole`), at the file's own mode.
 * @param home The store's root folder.
 * @param file The file's path from the inbox.
 * @param text The text it is to hold.
 */
export const inboxFileWritten = (home: string, file: string, text: string) => {
  const at = path.join(inboxDir(home), file);
  writeWhole(at, text, { mode: fs.statSync(at).mode & 0o777 });
};

/** Where `at` really is, every link followed; its path as it is written where it does not resolve. */
const realAt = (at: string) => {
  try {
    return fs.realpathSync(at);
  } catch {
    return path.resolve(at);
  }
};

/**
 * Where the folder of every run really is, every link followed; its path as it is written where it does not resolve.
 * @param home The store's root folder.
 */
export const runsReal = (home: string) => realAt(runsDir(home));

/** Whether a path is a directory, a link to one followed: false where nothing is there. */
const isDirectory = (at: string) => Boolean(fileReads.statSync(at, { throwIfNoEntry: false })?.isDirectory());

/** The files under a folder, each by its path in it, in name order: none where the folder is not there. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const filesUnder = (at: string): string[] =>
  fs.existsSync(at) && isDirectory(at)
    ? fs
        .readdirSync(at, { withFileTypes: true })
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
        .flatMap((e) => (e.isDirectory() ? filesUnder(path.join(at, e.name)).map((f) => path.join(e.name, f)) : [e.name]))
    : [];

/** The names of the folders directly in a folder, in name order. */
const foldersIn = (at: string) =>
  fs
    .readdirSync(at, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort();

/**
 * The folders of a run another is handed, each only where it is a directory now: its steps' files, with the names of the steps' folders,
 * and its inputs, with the files in them.
 * @param home The store's root folder.
 * @param id The id of the run handed.
 */
export const handedFolders = (home: string, id: string) => {
  const artifacts = path.dirname(artifactsDir(home, { id }, 'step'));
  const inputs = inputsDir(home, { id });
  const [hasInputs, hasArtifacts] = [isDirectory(inputs), isDirectory(artifacts)];
  return {
    ...(hasArtifacts ? { artifacts, stepFolders: foldersIn(artifacts) } : {}),
    ...(hasInputs ? { inputs, inputFiles: filesUnder(inputs) } : {}),
  };
};

/**
 * The folder a step of a folder run works in, made where it is not there.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step's name.
 */
export const workFolderMade = (home: string, id: string, step: string) => {
  const workspace = path.join(workRoot(home, id), step);
  fs.mkdirSync(workspace, { recursive: true });
  return workspace;
};

/**
 * Refuses, with exit 2 and nothing removed, a `given` in a step's work folder that is a link or not a directory: `givenCopied` empties and
 * writes that path on each filing, and would otherwise remove and write wherever the link points, outside the folder. Passes when it is
 * absent.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step's name.
 */
export function givenOwned(home: string, id: string, step: string) {
  const at = path.join(workRoot(home, id), step, GIVEN);
  const found = fs.lstatSync(at, { throwIfNoEntry: false });
  if (!found || (found.isDirectory() && !found.isSymbolicLink())) return;
  const what = found.isSymbolicLink() ? 'a link' : 'not a directory';
  throw new Conflict({
    details: { causes: [{ reason: 'FieldValueInvalid', field: GIVEN }] },
    message:
      `${at} is ${what}, and \`${GIVEN}/\` in a step's folder is the run's own: it is emptied and written each time the step is filed, so it is never followed. ` +
      `Remove or rename it — the step's own work belongs outside \`${GIVEN}/\` — and the next tick files the step.`,
  });
}

/**
 * Replaces the folder `to` of a step's work folder with a copy of the directory `from`, taken now, or with nothing when `from` is not
 * there. The copy leaves out:
 * - every symlink, unfollowed: a link in a step's folder pointing out of it undoes the fence, as `writeWorkflow` refuses by name;
 * - the source's own `given/` directory, which the run made for that step: what a step waits on is what that step made. A regular file
 *   a step wrote and called `given` is its work, and is copied.
 *
 * `to` is emptied first, never merged over: a step is filed again after a person sends work back to it (`sentBack`), and its copy then
 * holds no file the parent has since deleted or renamed. `givenOwned` is asked before.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 * @param to The folder's path from the step's work folder.
 * @param from The folder another step worked in; the run's inputs where it is left out.
 */
export function givenCopied(home: string, run: Of, step: string, to: string, from = inputsDir(home, run)) {
  const target = path.join(workRoot(home, run.id), step, to);
  fs.rmSync(target, { recursive: true, force: true });
  if (!fs.existsSync(from)) return;
  const skip = path.join(from, GIVEN);
  fs.cpSync(from, target, {
    recursive: true,
    force: true,
    filter: (src) => {
      const at = fs.lstatSync(src);
      return !at.isSymbolicLink() && !(src === skip && at.isDirectory());
    },
  });
}

/**
 * A run's cache, made where it is not there.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runCacheMade = (home: string, id: string) => {
  const cache = runCache(home, id);
  fs.mkdirSync(cache, { recursive: true });
  return cache;
};

/**
 * The cache the installs of a clone Nemia keeps fetch into, made where it is not there.
 * @param home The store's root folder.
 * @param name The clone's name in the caches.
 */
export const cloneCacheMade = (home: string, name: string) => {
  const cache = cloneCache(home, name);
  fs.mkdirSync(cache, { recursive: true });
  return cache;
};

/**
 * A run's cache removed, there or not, off the thread.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runCacheRemoved = (home: string, id: string) => fs.promises.rm(runCache(home, id), { recursive: true, force: true });

/** The folder of every run's worktrees, or of one's. */
const worktreesDir = (home: string, id = '') => path.join(home, 'worktrees', id);

/**
 * Whether a run's folder of worktrees is there, or that of one of them, a link followed.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param worktree The worktree's own name, where one is asked of.
 */
export const worktreesThere = (home: string, id: string, worktree = '') => fs.existsSync(path.join(worktreesDir(home, id), worktree));

/**
 * Where the folder of every run's worktrees really is, every link followed; its path as it is written where it does not resolve.
 * @param home The store's root folder.
 */
export const worktreesReal = (home: string) => realAt(worktreesDir(home));

/**
 * Where a run's folder of worktrees really is, as git names what is in it: every link followed as far as it exists (`resolved`).
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runWorktreesReal = (home: string, id: string) => resolved(worktreesDir(home, id));

/**
 * Whether anything is at a run's folder of worktrees, or at one of them, a link not followed: one that leads nowhere counts.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param worktree The worktree's path from that folder, where one is asked of.
 */
export const worktreesStand = (home: string, id: string, worktree = '') =>
  fs.lstatSync(path.join(worktreesDir(home, id), worktree), { throwIfNoEntry: false }) !== undefined;

/**
 * The name of each entry of a run's folder of worktrees: none where it is gone.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const worktreeNames = (home: string, id: string) => {
  try {
    return fs.readdirSync(worktreesDir(home, id));
  } catch {
    return [];
  }
};

/**
 * Whether the folder `made` is a run's worktree itself, by real path; false where either is not there to resolve.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param name The worktree's own name.
 * @param made The folder asked about.
 */
export const worktreeIs = (home: string, id: string, name: string, made: string) => {
  try {
    return fs.realpathSync(made) === fs.realpathSync(path.join(worktreesDir(home, id), name));
  } catch {
    return false;
  }
};

/**
 * The name of each folder under `worktrees/` but the hidden ones (`.clearing`): a run's id each, where the store has that run.
 * @param home The store's root folder.
 */
export const worktreeRuns = (home: string) => {
  try {
    return fs
      .readdirSync(worktreesDir(home), { withFileTypes: true })
      .flatMap((n) => (n.isDirectory() && !n.name.startsWith('.') ? [n.name] : []));
  } catch {
    return [];
  }
};

/**
 * Each worktree of a run whose root holds a `node_modules` directory: one `lstat` each.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const worktreesInstalled = (home: string, id: string) => {
  const at = worktreesDir(home, id);
  let names: fs.Dirent[];
  try {
    names = fs.readdirSync(at, { withFileTypes: true });
  } catch {
    return [];
  }
  return names.flatMap((n) => {
    if (!n.isDirectory()) return [];
    const worktree = path.join(at, n.name);
    return fs.lstatSync(path.join(worktree, 'node_modules'), { throwIfNoEntry: false })?.isDirectory() ? [worktree] : [];
  });
};

/** The folder what is cleared waits in to be removed. */
const clearingDir = (home: string) => path.join(worktreesDir(home), '.clearing');

/**
 * Folders of a worktree renamed whole into `worktrees/.clearing/`, each in one move, and then removed off the thread: how many. A removal
 * cut short is finished by `emptyClearing`.
 * @param home The store's root folder.
 * @param worktree The worktree, by its path from `worktrees/`: its run's id, then its own name.
 * @param folders The folders, each by its path from the worktree.
 */
export async function foldersCleared(home: string, worktree: string, folders: readonly string[]) {
  const moved: string[] = [];
  for (const folder of folders) {
    fs.mkdirSync(clearingDir(home), { recursive: true });
    const to = path.join(clearingDir(home), `${Date.now().toString(36)}-${randomUUID()}`);
    fs.renameSync(path.join(worktreesDir(home), worktree, folder), to);
    moved.push(to);
  }
  await Promise.all(moved.map((to) => fs.promises.rm(to, { recursive: true, force: true })));
  return moved.length;
}

/**
 * What a clearing left in `worktrees/.clearing/` removed, where a removal was cut short by the daemon's end.
 * @param home The store's root folder.
 */
export async function emptyClearing(home: string) {
  const waiting = clearingDir(home);
  const left = await fs.promises.readdir(waiting).catch(() => []);
  await Promise.all(left.map((name) => fs.promises.rm(path.join(waiting, name), { recursive: true, force: true })));
}
