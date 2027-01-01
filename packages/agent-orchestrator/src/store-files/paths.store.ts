/**
 * The paths the store keeps files at, and what is done on them: the layer's bottom. It makes, lists, sizes and removes the files folders of
 * runs' steps (`runs/<id>/artifacts/<step>`) and moves what was left beside a run's worktrees into them; the rows that follow are
 * `products.store.ts`'s. The layer's other stores are over it, and a file outside the layer that hands `fs` a kept path is refused where
 * the guard sees it (`test/store-paths.test.ts`, whose header says what it does not follow). It imports no store file, since the record's
 * store is over it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import { HANDED_CLOSEOUT, isFilePath } from '../artifacts/artifacts.ts';
import { CARDS_FOLDER, type Beside, type Run } from '../record/record.ts';
import { GIVEN } from '../workspace/index.ts';
import { runFolderOf, type RunFolder } from './folders.ts';
import { GIT_NAME } from './met.ts';
import type { FileSeen, FoundAt } from './products.ts';
import { stepFileOf, uploadOf, type StrayKind } from './strays.ts';

/**
 * The folder of every run's record and the files beside it: `runs/` under the store's root.
 * @param home The store's root folder.
 */
export const runsDir = (home: string) => path.join(home, 'runs');

/**
 * The inbox's folder, which a card's workflow files are named from. Cards are rows: a file in it is no card, and `nemia doctor` says it is
 * there.
 * @param home The store's root folder.
 */
export const inboxDir = (home: string) => path.join(home, 'inbox');

/**
 * The folder earlier releases moved a record's old file to once it was imported: `imported/` under the store's root.
 * @param home The store's root folder.
 */
export const importedRoot = (home: string) => path.join(home, 'imported');

/**
 * The folder the uploads are kept in, or that of one namespace's: `files/<namespace>/<id>` for the bytes of one.
 * @param home The store's root folder.
 * @param namespace The namespace, a factory's name or `default`; the folder of them all where it is left out.
 */
export const uploadsDir = (home: string, namespace?: string) =>
  namespace === undefined ? path.join(home, 'files') : path.join(home, 'files', namespace);

/**
 * Where the bytes of one upload are kept.
 * @param home The store's root folder.
 * @param namespace The upload's namespace.
 * @param id The upload's id.
 */
export const uploadFile = (home: string, namespace: string, id: string) => path.join(uploadsDir(home, namespace), id);

/**
 * The directory `nemia start --input` copies a run's files into: the run's own, beside its artifacts and outside every workspace, so a file
 * a person gave the run reaches each step without riding a branch. Named on each brief (`inputsLine`) with the names on the record.
 *
 * Outside every workspace is what a folder run's steps cannot reach: they run fenced to their own folder. So a folder run
 * copies this directory into each folder it makes (`folderPlace.make`), and their briefs name that copy.
 * @param home The store's root folder.
 * @param run The run, by its id.
 */
export const inputsDir = (home: string, run: Pick<Run, 'id'>) => path.join(runsDir(home), run.id, 'inputs');

/**
 * The directory `nemia start --card` copies each card a run is handed into, as `<name>.md`: `cards/` under its inputs (`inputsDir`).
 * @param home The store's root folder.
 * @param run The run, by its id.
 */
export const cardsDir = (home: string, run: Pick<Run, 'id'>) => path.join(inputsDir(home, run), CARDS_FOLDER);

/**
 * What the walled commands of a run keep between two of them, npm's cache first: `runs/<id>/cache`, one a run, since what one run's branch
 * writes there must reach no other, and gone with the run's folder.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const runCache = (home: string, id: string) => path.join(runsDir(home), id, CACHE);

/**
 * What the installs of a clone's own checkout keep: `caches/<name>`, apart from every run's.
 * @param home The store's root folder.
 * @param name The clone's name there, its folder's digest (`folderHash`).
 */
export const cloneCache = (home: string, name: string) => path.join(home, 'caches', name);

/**
 * The folder of the content under `hex` (`Run.workflowFiles`, `carriedFiles`, `dependencyFiles`, an entry of `agentFiles`), `frozen/<hex>`
 * in the store: shared by every run that froze it, and read-only. With no `hex`, the folder of all of it.
 * @param home The store's home folder.
 * @param hex The digest of one content, or undefined for the folder of every one.
 */
export const frozenDir = (home: string, hex?: string) => (hex === undefined ? path.join(home, 'frozen') : path.join(home, 'frozen', hex));

/**
 * The folders the files a step's definition names are in: the workflow's and the carried one, each only where a digest of it is named.
 * The step's own where it holds any (`Run.stepFolders`), whole, else the run's: what everything filed for a step is told and mounted.
 * @param home The store's home folder.
 * @param run The run, by the digests of its folders and of its steps' own.
 * @param step The step's name.
 */
export const stepFilesAt = (home: string, run: Pick<Run, 'workflowFiles' | 'carriedFiles' | 'stepFolders'>, step: string) => {
  const { workflowFiles, carriedFiles } = run.stepFolders?.[step] ?? run;
  return {
    ...(workflowFiles === undefined ? {} : { workflowFiles: frozenDir(home, workflowFiles) }),
    ...(carriedFiles === undefined ? {} : { carriedFiles: frozenDir(home, carriedFiles) }),
  };
};

/** The folder of a run that holds the folders its steps work in. */
const WORK = 'work';

/** The folder of a run its steps' tools keep what they fetch in. */
const CACHE = 'cache';

/**
 * A folder run's folders: `runs/<id>/work`, beside its artifacts and inputs, and removed with them.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const workRoot = (home: string, id: string) => path.join(runsDir(home), id, WORK);

/** A run's files directory, `runs/<id>/artifacts`: a folder for each step, and one for what was beside its worktrees. */
const filesDir = (home: string, id: string) => path.join(runsDir(home), id, 'artifacts');

/**
 * The directory the run makes for a step's files: screenshots, logs, reports — for the steps after it
 * and the person who decides.
 *
 * Beside the run's record, outside every workspace: a file written
 * into a worktree is committed by the next hand-off and rides the branch, and a gitignored one never
 * reaches the next step's worktree at all. `advance` makes it before it files the step, tells the step in
 * its brief (`artifactsContract`), and hands it to the step's check as `WF_ARTIFACTS`.
 * @param home The store's root folder.
 * @param run The run, by its id.
 * @param step The step's name.
 */
export const artifactsDir = (home: string, run: Pick<Run, 'id'>, step: string) => path.join(filesDir(home, run.id), step);

/**
 * Where a check finds the closeout of the step it judges (`writeCheckCloseout`): beside the run records, outside every workspace, since a
 * file inside one would be committed by the next hand-off and ride the branch.
 * @param home The store's root folder.
 * @param taskId The id of the check's task.
 */
export const checkCloseout = (home: string, taskId: string) => path.join(home, 'checks', `${taskId}.closeout.json`);

/**
 * Where a step is handed a stream of a check's whole output: `checks/<task>.<stream>.log` in the step's own files folder, which its session
 * reads.
 * @param dir The step's files folder (`artifactsDir`).
 * @param taskId The id of the check's task.
 * @param stream The stream.
 */
export const checkOutputFile = (dir: string, taskId: string, stream: 'stdout' | 'stderr') =>
  path.join(dir, CHECKS, `${taskId}.${stream}.log`);

/** What is at a path, its link not followed: undefined where nothing is. */
const at = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false });

/**
 * The run's files directory while it is a directory and no link; else undefined.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const filesAt = (home: string, id: string) => (at(filesDir(home, id))?.isDirectory() ? filesDir(home, id) : undefined);

/**
 * Remove the run's files directory: null once it is gone; else the first line of what the filesystem said.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export function dropFiles(home: string, id: string) {
  try {
    fs.rmSync(filesDir(home, id), { recursive: true, force: true });
    return null;
  } catch (err) {
    return at(filesDir(home, id)) ? ((err as Error).message.split('\n')[0] ?? '') : null;
  }
}

/** The folder of a run's files directory that holds what was left beside its worktrees: no step has its name, which starts with no dot. */
const BESIDE = '.beside-worktree';

/** Whether `err` says the file or folder is not there. */
const isGone = (err: unknown) => typeof err === 'object' && err !== null && 'code' in err && err.code === 'ENOENT';

/** The names in `folder`, none where it is not there. */
const namesIn = (folder: string) => {
  try {
    return fs.readdirSync(folder);
  } catch (err) {
    if (isGone(err)) return [];
    throw err;
  }
};

/**
 * Move each entry left in a run's folder of worktrees `within` into its files directory, in a folder of this move's own, and remove
 * `within`: how many moved and where. Nothing is deleted and nothing written over; an entry a cut-short move took is not looked for again.
 * Throws what the filesystem said where one would not move, what is still in `within` left there.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param within The run's folder of worktrees, none of which is listed any more.
 * @param at When it is moved, an ISO time: it names the folder.
 */
export function keepBeside(home: string, id: string, within: string, at: string) {
  const names = namesIn(within);
  const kept = path.join(filesDir(home, id), BESIDE, at.replace(/[:.]/g, '-'));
  if (names.length > 0) {
    fs.mkdirSync(path.dirname(kept), { recursive: true });
    fs.mkdirSync(kept);
    for (const name of names) fs.renameSync(path.join(within, name), path.join(kept, name));
  }
  try {
    fs.rmdirSync(within);
  } catch (err) {
    if (!isGone(err)) throw err;
  }
  return { entries: names.length, at: kept } satisfies Beside;
}

/**
 * What the moves of `keepBeside` keep of a run, over every one of them; undefined where they keep nothing.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const keptBeside = (home: string, id: string) => {
  const kept = path.join(filesDir(home, id), BESIDE);
  const entries = namesIn(kept).reduce((sum, move) => sum + namesIn(path.join(kept, move)).length, 0);
  return entries === 0 ? undefined : ({ entries, at: kept } satisfies Beside);
};
/**
 * The run's own copy of its factory's home under `runs/<id>/home`, and with `hex` the one copy under that digest (`Run.homeFiles`): the
 * folder each local session of a run started before the home was kept in the store starts in.
 * @param home The store's root.
 * @param id The run's id.
 * @param hex The digest of one copy, or undefined for the folder of every copy.
 */
export const formerHomeOf = (home: string, id: string, hex?: string) =>
  path.join(runsDir(home), id, 'home', ...(hex === undefined ? [] : [hex]));

/**
 * The folder a run's local sessions start in (`sessionStart`), its factory's home: the one kept in the store (`frozen/<hex>`,
 * `Run.frozenHome`), shared and read-only; else the run's own copy of a run started before the store kept it (`Run.homeFiles`), until the
 * home conversion (`homeConverted`) keeps that in the store; undefined where the run froze no home.
 * @param home The store's root.
 * @param run The run: its id and the digest of its home.
 */
export const runHomeAt = (home: string, run: Pick<Run, 'id' | 'frozenHome' | 'homeFiles'>) =>
  run.frozenHome !== undefined
    ? frozenDir(home, run.frozenHome)
    : run.homeFiles === undefined
      ? undefined
      : formerHomeOf(home, run.id, run.homeFiles);

/**
 * The names of the files in the store's folder of checks; throws as the folder's read does.
 * @param home The store's root folder.
 */
export const checkFiles = (home: string) => fs.readdirSync(path.join(home, 'checks'));

/**
 * Remove a run's folder of worktrees where it is empty; throws where it is not, or is not there.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const emptyWorktreesRemoved = (home: string, id: string) => fs.rmdirSync(path.join(home, 'worktrees', id));

/** The folder's step, `''`, where a listing names the folder of what was beside a run's worktrees: no step has that name. */
export const BESIDE_STEP = '';

/** The folder of the checks' logs in a step's files folder, which the run writes. */
const CHECKS = 'checks';

/** What the run itself writes at the top of a step's files folder: its closeout, what it was given and its checks' logs. */
const isRuns = (name: string, folder: boolean) => (folder ? name === GIVEN || name === CHECKS : name === HANDED_CLOSEOUT);

/** The folder a listing of `step` walks. */
const folderOf = (home: string, id: string, step: string) => path.join(filesDir(home, id), step === BESIDE_STEP ? BESIDE : step);

/** How many files of a listing are looked at before the thread is given up. */
const BURST = 64;

/** What a read of the disk answers, or `gone` where the path is not there. */
const orGone = async <A>(read: Promise<A>, gone: A) => {
  try {
    return await read;
  } catch (err) {
    if (isGone(err)) return gone;
    throw err;
  }
};

/** A file as its row holds it. */
const seenOf = (st: fs.Stats) => ({ size: st.size, writtenMs: Math.max(0, Math.trunc(st.mtimeMs)) }) satisfies FileSeen;

/** Each regular file under `top`, by its path from it: at any depth, no link followed, what the run writes left out where `ofStep`. */
const walked = async (top: string, ofStep: boolean) => {
  const seen = new Map<string, FileSeen>();
  const folders = [''];
  for (let folder = folders.pop(); folder !== undefined; folder = folders.pop()) {
    const entries = await orGone(fs.promises.readdir(path.join(top, folder), { withFileTypes: true }), []);
    const files: string[] = [];
    for (const entry of entries) {
      if (ofStep && folder === '' && isRuns(entry.name, entry.isDirectory())) continue;
      const rel = path.posix.join(folder, entry.name);
      if (entry.isDirectory()) folders.push(rel);
      else if (!entry.isSymbolicLink()) files.push(rel);
    }
    for (let from = 0; from < files.length; from += BURST)
      await Promise.all(
        files.slice(from, from + BURST).map(async (rel) => {
          const st = await orGone(fs.promises.lstat(path.join(top, rel)), undefined);
          if (st?.isFile()) seen.set(rel, seenOf(st));
        }),
      );
  }
  return seen;
};

/** What a listing reads of a step's `closeout.json`: what it hands over, each a path, a file by its path, or a value. */
const closeoutIn = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({ artifacts: Schema.Array(Schema.Unknown) })));

/**
 * The paths under the step's folder that `told`, the artifacts its closeout told the runtime, and its `closeout.json` name as files, but
 * what the run writes there. The run leaves a file it did not find out of `closeout.json`, so `told` alone says what was missing from the
 * start; a node that files no task told nothing, and a closeout that does not read names nothing.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose closeout named them.
 * @param told What it named.
 */
export const namedIn = async (home: string, id: string, step: string, told: readonly unknown[]) => {
  const text = await orGone(fs.promises.readFile(path.join(folderOf(home, id, step), HANDED_CLOSEOUT), 'utf8'), '');
  const said = Option.match(closeoutIn(text), { onNone: () => [], onSome: (closeout) => closeout.artifacts });
  const top = `/${path.posix.join('runs', id, 'artifacts', step)}/`;
  return [...said, ...told].flatMap((one) => {
    const file = typeof one === 'string' ? one : (one as { path?: unknown } | null)?.path;
    if (typeof file !== 'string') return [];
    const from = file.indexOf(top);
    const rel = path.posix.normalize(path.isAbsolute(file) ? (from < 0 ? '..' : file.slice(from + top.length)) : file);
    const [first = '', ...rest] = rel.split('/');
    return first === '..' || first === '.' || first === '' || isRuns(first, rest.length > 0) ? [] : [rel];
  });
};

/**
 * What is in a files folder of a run now: each regular file at any depth, no link followed and nothing the run writes itself, and the paths
 * its closeout names that are not there at all. Empty where the folder is not there; rejects with what the filesystem said where it does
 * not read. The walk gives up the thread as it goes.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder it is, or `BESIDE_STEP`.
 * @param told The artifacts the closeout of the try listed told the runtime, none for a node that files no task; null where that try signed
 * no closeout, so the one in the folder is an earlier try's and names nothing this one owes.
 */
export const folderListed = async (home: string, id: string, step: string, told: readonly unknown[] | null) => {
  const top = folderOf(home, id, step);
  const ofStep = step !== BESIDE_STEP;
  if (!(await orGone(fs.promises.lstat(top), undefined))?.isDirectory())
    return { files: new Map<string, FileSeen>(), missed: [] as string[] };
  const files = await walked(top, ofStep);
  const missed: string[] = [];
  for (const rel of ofStep && told !== null ? await namedIn(home, id, step, told) : [])
    if (!files.has(rel) && (await orGone(fs.promises.lstat(path.join(top, rel)), undefined)) === undefined) missed.push(rel);
  return { files, missed };
};

/**
 * What the top of a step's files folder holds: how many regular files, their bytes, and whether it holds a folder, which is not walked;
 * what the run writes there is left out. Undefined where the folder is not there; rejects where it does not read.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder it is.
 */
export const folderTop = async (home: string, id: string, step: string) => {
  const top = folderOf(home, id, step);
  const entries = await orGone(fs.promises.readdir(top, { withFileTypes: true }), undefined);
  if (entries === undefined) return undefined;
  const own = entries.filter((entry) => !isRuns(entry.name, entry.isDirectory()));
  const files = own.filter((entry) => entry.isFile());
  const totals = { count: 0, size: 0, deeper: own.some((entry) => entry.isDirectory()) };
  for (let from = 0; from < files.length; from += BURST)
    for (const st of await Promise.all(
      files.slice(from, from + BURST).map((entry) => orGone(fs.promises.lstat(path.join(top, entry.name)), undefined)),
    )) {
      if (!st?.isFile()) continue;
      totals.count += 1;
      totals.size += st.size;
    }
  return totals;
};

/**
 * What is at `rel` under a step's files folder, each folder on the way a folder of its own: its stat; `nothing` where a part of the way or
 * the file is not there; `unread` where a link stands on the way, or a part of it is no folder.
 */
const placedAt = async (home: string, id: string, step: string, rel: string) => {
  if (!isFilePath(rel)) return 'unread' as const;
  let place = folderOf(home, id, step);
  let st = await orGone(fs.promises.lstat(place), undefined);
  for (const part of rel.split('/')) {
    if (st === undefined) return 'nothing' as const;
    if (!st.isDirectory()) return 'unread' as const;
    place = path.join(place, part);
    st = await orGone(fs.promises.lstat(place), undefined);
  }
  if (st === undefined) return 'nothing' as const;
  return st.isFile() ? { place, st } : ('unread' as const);
};

/**
 * The regular files there are now at `paths` of a step's files folder, by path, no link followed: a path where none is has no entry.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder it is.
 * @param paths The paths looked at, from the folder.
 */
export const filesNow = async (home: string, id: string, step: string, paths: readonly string[]) => {
  const seen = new Map<string, FileSeen>();
  for (let from = 0; from < paths.length; from += BURST)
    await Promise.all(
      paths.slice(from, from + BURST).map(async (rel) => {
        const found = await placedAt(home, id, step, rel);
        if (typeof found !== 'string') seen.set(rel, seenOf(found.st));
      }),
    );
  return seen;
};

/**
 * One file of a step's files folder opened: its bytes where they were read (`read`); `nothing` where no file is at the path; `unread` where
 * what is there is no regular file, is reached by a link, or does not read. Read only where what was opened is the file looked at, so a
 * folder on the way swapped for a link after the look reads nothing.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder it is.
 * @param rel The file's path from the folder.
 */
export const fileFound = async (home: string, id: string, step: string, rel: string) => {
  const none = (found: Exclude<FoundAt, 'read'>) => ({ found, bytes: null });
  try {
    const looked = await placedAt(home, id, step, rel);
    if (typeof looked === 'string') return none(looked);
    const file = await fs.promises.open(looked.place, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const opened = await file.stat();
      if (!opened.isFile() || opened.ino !== looked.st.ino || opened.dev !== looked.st.dev) return none('unread');
      return { found: 'read' as const, bytes: await file.readFile() };
    } finally {
      await file.close();
    }
  } catch (err) {
    return none(isGone(err) ? 'nothing' : 'unread');
  }
};

/** What is at `rel` under a step's files folder, as `placedAt` looks, in one go: undefined where no regular file of the folder is there. */
const placedNow = (home: string, id: string, step: string, rel: string) => {
  if (!isFilePath(rel)) return undefined;
  let place = folderOf(home, id, step);
  let st = at(place);
  for (const part of rel.split('/')) {
    if (!st?.isDirectory()) return undefined;
    place = path.join(place, part);
    st = at(place);
  }
  return st?.isFile() ? { place, st } : undefined;
};

/**
 * One file of a step's files folder taken away where `due` says so of it, no link followed: the look and the removal in one go, so nothing
 * of this process comes between them. What `due` said, the file it was asked of, null for none, and the first line of what the filesystem
 * said where it would not go.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder it is.
 * @param rel The file's path from the folder.
 * @param due What is done of the file as it is now.
 */
export const fileTaken = <Due extends string>(
  home: string,
  id: string,
  step: string,
  rel: string,
  due: (file: FileSeen | null) => Due | 'unlink',
) => {
  const found = placedNow(home, id, step, rel);
  const file = found === undefined ? null : seenOf(found.st);
  const said = due(file);
  if (found === undefined || said !== 'unlink') return { said, file, why: null };
  try {
    fs.unlinkSync(found.place);
  } catch (err) {
    if (!isGone(err)) return { said, file, why: (err as Error).message.split('\n')[0] ?? '' };
  }
  return { said, file, why: null };
};

/**
 * The folders of a run's files directory that are of steps, by name, and how many moves the folder of what was beside its worktrees holds.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const foldersThere = async (home: string, id: string) => {
  const folders = async (dir: string) =>
    (await orGone(fs.promises.readdir(dir, { withFileTypes: true }), [])).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const top = await folders(filesDir(home, id));
  return {
    steps: top.filter((name) => name !== BESIDE),
    moves: top.includes(BESIDE) ? (await folders(path.join(filesDir(home, id), BESIDE))).length : 0,
  };
};

/** What is under `dir` removed but `kept` and the folders on the way to them, no link followed: the paths that went. */
const removedBut = (dir: string, kept: ReadonlySet<string>, ways: ReadonlySet<string>) => {
  const removed: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const place = path.join(dir, entry.name);
    if (entry.isDirectory() && ways.has(place)) removed.push(...removedBut(place, kept, ways));
    else if (entry.isDirectory() || !kept.has(place)) {
      fs.rmSync(place, { recursive: true, force: true });
      removed.push(`${place}${entry.isDirectory() ? '/' : ''}`);
    }
  }
  return removed satisfies string[];
};

/**
 * The run's own folder removed, all of it but the files `kept`, each where it is, no link followed: the paths that went, the folder alone
 * where nothing is kept, and the folder of words said that an import left empty beside it. One cut short is finished by the next call.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param kept The files that stay, each by its step (`BESIDE_STEP`) and its path from that step's files folder.
 */
export const runFolderRemoved = (home: string, id: string, kept: readonly { readonly step: string; readonly path: string }[]) => {
  const own = path.join(runsDir(home), id);
  fs.rmSync(`${own}.said`, { recursive: true, force: true });
  const there = at(own);
  if (there === undefined) return [];
  if (kept.length === 0 || !there.isDirectory()) {
    fs.rmSync(own, { recursive: true, force: true });
    return [`${own}/`];
  }
  const files = new Set<string>();
  const ways = new Set<string>();
  for (const one of kept) {
    const place = path.join(folderOf(home, id, one.step), one.path);
    files.add(place);
    for (let way = path.dirname(place); way !== own && !ways.has(way); way = path.dirname(way)) ways.add(way);
  }
  return removedBut(own, files, ways);
};

/**
 * The folders left empty on the way up from a file taken away of a run that is gone, removed, the run's own among them, up to the first
 * that holds something.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param step The step whose folder the file was in.
 * @param rel The file's path from the folder.
 */
export const emptyWaysRemoved = (home: string, id: string, step: string, rel: string) => {
  const top = runsDir(home);
  for (let way = path.dirname(path.join(folderOf(home, id, step), rel)); way !== top; way = path.dirname(way))
    try {
      fs.rmdirSync(way);
    } catch (err) {
      if (!isGone(err)) return;
    }
};

/** The names in `dir`, none where it is not there or is no folder of its own, a link among them. */
const entriesOf = async (dir: string) =>
  (await orGone(fs.promises.lstat(dir), undefined))?.isDirectory() ? orGone(fs.promises.readdir(dir, { withFileTypes: true }), []) : [];

/** Whether a folder of its own is at `at`, a link being none. */
const isFolder = async (at: string) => (await orGone(fs.promises.lstat(at), undefined))?.isDirectory() ?? false;

/** Whether `is` answers so of one of `items`, asked in turn until one does. */
const anyOf = async <A>(items: readonly A[], is: (item: A) => Promise<boolean>) => {
  for (const item of items) if (await is(item)) return true;
  return false;
};

/**
 * The folders there are now of a run, each once, by its kind and name (`runFolderOf`): names alone are read, and no link is followed, so
 * a factory's volume linked among them is none. Its checks' logs and its checks' closeouts are said as one folder each. A folder that is
 * not there is left out; rejects with what the filesystem said where one does not read.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param tasks The tasks of the run and of its checks, whose closeouts are looked for.
 */
export const runFoldersThere = async (home: string, id: string, tasks: readonly string[]) => {
  const found: RunFolder[] = [];
  const met = (top: string, folder: string, leaf: string | null, directory: boolean) => {
    const one = runFolderOf({ top, folder, leaf, directory });
    if (one !== null) found.push(one);
  };
  const trees = path.join(home, 'worktrees', id);
  for (const entry of await entriesOf(trees)) {
    met('worktrees', entry.name, null, entry.isDirectory());
    if (entry.isDirectory()) met('worktrees', entry.name, 'node_modules', await isFolder(path.join(trees, entry.name, 'node_modules')));
  }
  const own = path.join(runsDir(home), id);
  for (const entry of await entriesOf(own)) {
    met('runs', entry.name, null, entry.isDirectory());
    if (entry.name === WORK) for (const step of await entriesOf(path.join(own, WORK))) met('runs', WORK, step.name, step.isDirectory());
  }
  const steps = (await entriesOf(filesDir(home, id))).filter((entry) => entry.isDirectory());
  if (await anyOf(steps, (step) => isFolder(path.join(filesDir(home, id), step.name, CHECKS))))
    found.push({ kind: 'check-logs', name: '' });
  if (await anyOf(tasks, async (task) => (await orGone(fs.promises.lstat(checkCloseout(home, task)), undefined))?.isFile() ?? false))
    found.push({ kind: 'check-closeouts', name: '' });
  return found;
};

/**
 * The step whose files folder has the name `folder`, `BESIDE_STEP` for that of what was beside a run's worktrees.
 * @param folder The name of a folder of the run's files directory.
 */
export const stepOfFolder = (folder: string) => (folder === BESIDE ? BESIDE_STEP : folder);

/** Where a stray that is no step's file, no upload and no transcript is. */
const strayAt = (home: string, kind: WholeStray, name: string) =>
  kind === 'run-folder'
    ? path.join(runsDir(home), name)
    : kind === 'run-worktrees'
      ? path.join(home, 'worktrees', name)
      : checkCloseout(home, name);

/** A stray the store keeps outside the files of a step and the uploads, and the runtime does not. */
type WholeStray = Exclude<StrayKind, 'step-file' | 'upload' | 'transcript'>;

/** Whether a git checkout is in the folder `at`, at any depth, no link followed. Rejects where a folder in it does not read. */
const holdsCheckout = async (at: string) => {
  const inside = [at];
  for (let dir = inside.pop(); dir !== undefined; dir = inside.pop()) {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    if (entries.some((entry) => entry.name === GIT_NAME)) return true;
    for (const entry of entries) if (entry.isDirectory()) inside.push(path.join(dir, entry.name));
  }
  return false;
};

/** Whether the file at `rel` in the files folder `folder` is in a git checkout: one of the folders above it, up to that one, is. */
const inCheckout = (folder: string, rel: string) => {
  const above = path.dirname(rel) === '.' ? [] : path.dirname(rel).split('/');
  const dirs = [folder, ...above.map((_, n) => path.join(folder, ...above.slice(0, n + 1)))];
  return anyOf(dirs, async (dir) => (await fs.promises.readdir(dir)).includes(GIT_NAME));
};

/**
 * The bytes or the part of an upload by its name as a stray, no link followed on the way to it: undefined where no regular file is there.
 */
const uploadNow = (home: string, name: string) => {
  const { namespace, file } = uploadOf(name);
  if (![uploadsDir(home), uploadsDir(home, namespace)].every((dir) => at(dir)?.isDirectory())) return undefined;
  const place = uploadFile(home, namespace, file);
  const st = at(place);
  return st?.isFile() ? { place, st } : undefined;
};

/**
 * The bytes or the part of an upload no row names removed, one already gone taken as removed. Throws what the filesystem said where it
 * would not go.
 * @param home The store's root folder.
 * @param name Its name as a stray.
 */
export const uploadTaken = (home: string, name: string) => {
  const found = uploadNow(home, name);
  if (found !== undefined) fs.unlinkSync(found.place);
};

/**
 * What is there now of a stray, no link followed: whether it is still what its kind says, a folder or a file; its size where it is a file,
 * and when it was last written where it is an upload's; and whether a git checkout is in it, or it is in one. Rejects with what the
 * filesystem said where it does not read.
 * @param home The store's root folder.
 * @param kind What it may be a stray of.
 * @param name Its name.
 * @param walked Whether a checkout is in the folder, where a walk just read it whole; it is walked where not given.
 */
export const strayLooked = async (home: string, kind: Exclude<StrayKind, 'transcript'>, name: string, walked?: boolean) => {
  if (kind === 'step-file') {
    const { run, folder, path: rel } = stepFileOf(name);
    const file = (await filesNow(home, run, stepOfFolder(folder), [rel])).get(rel);
    const checkout = file !== undefined && (await inCheckout(path.join(filesDir(home, run), folder), rel));
    return { there: file !== undefined, checkout, size: file?.size ?? null };
  }
  if (kind === 'upload') {
    const found = uploadNow(home, name);
    const seen = found && seenOf(found.st);
    return { there: seen !== undefined, checkout: false, size: seen?.size ?? null, writtenMs: seen?.writtenMs ?? null };
  }
  const place = strayAt(home, kind, name);
  const st = await orGone(fs.promises.lstat(place), undefined);
  if (kind === 'check-closeout') return { there: st?.isFile() === true, checkout: false, size: st?.size ?? null };
  const there = st?.isDirectory() === true;
  return { there, checkout: there && (walked ?? (await holdsCheckout(place))), size: null };
};

/**
 * The closeout of a check removed, one already gone taken as removed: whether it went.
 * @param home The store's root folder.
 * @param task The check's task.
 */
export const closeoutTaken = (home: string, task: string) => {
  try {
    fs.rmSync(checkCloseout(home, task), { force: true });
    return true;
  } catch {
    return false;
  }
};

/**
 * A stray that is no step's file, no upload and no transcript removed, a folder off the thread with no link in it followed. Rejects with
 * what the filesystem said where it would not go.
 * @param home The store's root folder.
 * @param kind What it is a stray of.
 * @param name Its name.
 */
export const strayTaken = (home: string, kind: WholeStray, name: string) =>
  fs.promises.rm(strayAt(home, kind, name), { recursive: true, force: true });

/**
 * The folders of a folder run that go once it is over: those its steps worked in, and the cache beside them.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const workFoldersOf = (home: string, id: string) => [WORK, CACHE].map((name) => path.join(runsDir(home), id, name));

/**
 * Whether anything is at one of the folders `workFoldersOf` names, a link followed.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const workFoldersThere = (home: string, id: string) => workFoldersOf(home, id).some((folder) => fs.existsSync(folder));

/**
 * Whether the run has the folder its steps worked in, no link being one.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const workStands = (home: string, id: string) =>
  fs.lstatSync(path.join(runsDir(home), id, WORK), { throwIfNoEntry: false })?.isDirectory() ?? false;

/**
 * The folders `workFoldersOf` names removed, the cache last, so a removal cut short still finds the work folder's mark to finish. A link in
 * them is removed and never followed, and one that is gone is done. Rejects with what the filesystem said where one does not go.
 * @param home The store's root folder.
 * @param id The run's id.
 */
export const workRemoved = async (home: string, id: string) => {
  for (const folder of workFoldersOf(home, id)) await fs.promises.rm(folder, { recursive: true, force: true });
};

/**
 * The name of the work folder of the run that `workspace` is, null for a workspace that is none, as a repository is. Told by the path's
 * end, so a store read where it was copied to answers the same.
 * @param id The run's id.
 * @param workspace The folder a step works in, as the run's record says it.
 */
export const workFolderNamed = (id: string, workspace: string | null) =>
  workspace !== null && path.dirname(workspace).endsWith(`${path.sep}${path.join('runs', id, WORK)}`) ? path.basename(workspace) : null;

/**
 * The regular files of a work folder of the run, each whether the run copied it in, and the files at the same path in the files folders of
 * `steps`. No link is followed, and the walk gives up the thread as it goes.
 * @param home The store's root folder.
 * @param id The run's id.
 * @param folder The work folder's name.
 * @param steps The steps that worked there.
 */
export const workFilesNow = async (home: string, id: string, folder: string, steps: readonly string[]) => {
  const files = await walked(path.join(runsDir(home), id, WORK, folder), false);
  const kept: ReadonlyMap<string, FileSeen>[] = [];
  for (const step of steps) kept.push(await filesNow(home, id, step, [...files.keys()]));
  return [...files].map(([rel, file]) => ({
    file: { ...file, given: rel.startsWith(`${GIVEN}/`) },
    copies: kept.flatMap((there) => there.get(rel) ?? []),
  }));
};
