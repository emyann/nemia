/**
 * What the run itself writes in a step's files folder (`runs/<id>/artifacts/<step>`) and among the checks' files (`checks/`): the folder
 * made before its step runs, the step's closeout, the copies of what it named in its workspace, what a check printed, what a script or a
 * command node is asked and answers, and what a join hands on. And what is there of what the step handed over: one file looked for
 * (`stepFileThere`), and all of them (`artifactFiles`). Their rows are written off `paths.store.ts`'s listing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { artifactPlace, HANDED_CLOSEOUT, type ArtifactFile } from '../artifacts/artifacts.ts';
import type { Run } from '../record/record.ts';
import { artifactsDir, checkCloseout, checkOutputFile } from './paths.store.ts';

/** The run whose folder it is. */
type Of = Pick<Run, 'id'>;

/** What is at a path, its link not followed: undefined where nothing is. */
const at = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false });

/**
 * A step's files folder, made where it is not there.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 */
export const stepFilesMade = (home: string, run: Of, step: string) => {
  const dir = artifactsDir(home, run, step);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

/**
 * Whether a step's files folder is there, a link followed.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 */
export const stepFilesThere = (home: string, run: Of, step: string) => fs.existsSync(artifactsDir(home, run, step));

/**
 * Whether a file of a step's files folder is a regular file inside it, with every link on the way to either followed.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 * @param rel The file's path from the folder.
 */
export const stepFileThere = (home: string, run: Of, step: string, rel: string) => {
  const dir = artifactsDir(home, run, step);
  try {
    const real = fs.realpathSync(path.join(dir, rel));
    return artifactPlace(real, fs.realpathSync(dir)) === 'files' && fs.statSync(real).isFile();
  } catch {
    return false;
  }
};

/**
 * Every file in a step's files directory, every level down, with its size: where a near name of a file it lacked is looked for
 * (`lackLines`). Regular files only, and no link is followed, so nothing outside the directory is listed because something inside it
 * points there. Not the closeout the run wrote there (`HANDED_CLOSEOUT`), which is no file the step handed over.
 * @param home The store's root.
 * @param run The run, by its id.
 * @param stepName The step's name.
 */
export function artifactFiles(home: string, run: Of, stepName: string) {
  const found: ArtifactFile[] = [];
  const top = artifactsDir(home, run, stepName);
  const walk = (dir: string) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const at = path.join(dir, entry.name);
      if (dir === top && entry.name === HANDED_CLOSEOUT) continue;
      if (entry.isDirectory()) walk(at);
      else if (entry.isFile()) found.push({ path: at, bytes: fs.lstatSync(at).size });
    }
  };
  walk(top);
  return found.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * A step's closeout written in its files folder, a link left at its name taken away first and never written through.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 * @param text The closeout.
 */
export const closeoutHanded = (home: string, run: Of, step: string, text: string) => {
  const file = path.join(artifactsDir(home, run, step), HANDED_CLOSEOUT);
  if (at(file)?.isSymbolicLink()) fs.unlinkSync(file);
  stepFilesMade(home, run, step);
  fs.writeFileSync(file, text);
};

/**
 * Whether a step's files folder holds the closeout the run writes there (`closeoutHanded`): a file, never a link.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 */
export const holdsCloseout = (home: string, run: Of, step: string) =>
  at(path.join(artifactsDir(home, run, step), HANDED_CLOSEOUT))?.isFile() ?? false;

/**
 * Whether a copy of `rel` into `dir` would go through something a step may have made there: `dir`, or a directory on the way to the copy,
 * that is there and is not a plain directory — a link, a file — or something in the copy's place that is not a regular file. A directory
 * on the way that is not there yet blocks nothing, since it is made plain. Looks, and makes nothing.
 */
function copyBlocked(dir: string, rel: string) {
  let to = dir;
  for (const part of [
    '.',
    ...path
      .dirname(rel)
      .split(path.sep)
      .filter((p) => p && p !== '.'),
  ]) {
    to = path.join(to, part);
    const st = at(to);
    if (!st) return false;
    if (!st.isDirectory()) return true;
  }
  const there = at(path.join(dir, rel));
  return Boolean(there && !there.isFile());
}

/**
 * A file of a step's workspace copied into its files folder at the same path, with its times: whether it was copied. A copy with its
 * source's size and, within a millisecond, its time is left as it is, since a copy's time reads back a hair off its source's. Nothing is
 * written through a link in the folder, which a step may have made. Throws what the copy threw.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The step's name.
 * @param rel The file's path from the workspace's root, and from the folder.
 * @param source Where the file really is, in the workspace.
 */
export const fileCollected = (home: string, run: Of, step: string, rel: string, source: string) => {
  const dir = artifactsDir(home, run, step);
  if (copyBlocked(dir, rel)) return false;
  const to = path.join(dir, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const from = fs.statSync(source);
  const there = at(to);
  if (there && there.size === from.size && Math.abs(there.mtimeMs - from.mtimeMs) < 1) return false;
  fs.copyFileSync(source, to);
  fs.utimesSync(to, from.atime, from.mtime);
  return true;
};

/**
 * What a node is asked, written in its files folder: a script condition's request.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The node's name.
 * @param name The file's name.
 * @param text What it is asked.
 */
export const requestWritten = (home: string, run: Of, step: string, name: string, text: string) =>
  fs.writeFileSync(path.join(artifactsDir(home, run, step), name), text);

/**
 * The file a node answers in taken away, there or not, so what is read once it ran is its own answer.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The node's name.
 * @param name The file's name.
 */
export const answerCleared = (home: string, run: Of, step: string, name: string) =>
  fs.rmSync(path.join(artifactsDir(home, run, step), name), { force: true });

/**
 * The folder of the checks' files, made where it is not there.
 * @param home The store's root folder.
 */
export const checksMade = (home: string) => fs.mkdirSync(path.join(home, 'checks'), { recursive: true });

/**
 * One of the checks' files removed, by its name, with all it holds where it is a folder: what it was, or null where nothing is there.
 * @param home The store's root folder.
 * @param name Its name in `checks/`.
 */
export const checkFileRemoved = (home: string, name: string) => {
  const file = path.join(home, 'checks', name);
  const found = at(file);
  if (!found) return null;
  fs.rmSync(file, { recursive: true, force: true });
  return found.isDirectory() ? 'folder' : 'file';
};

/**
 * The closeout a check judges written where the check reads it (`checkCloseout`): the path.
 * @param home The store's root folder.
 * @param taskId The id of the check's task.
 * @param text The closeout.
 */
export const checkCloseoutWritten = (home: string, taskId: string, text: string) => {
  const file = checkCloseout(home, taskId);
  fs.writeFileSync(file, text);
  return file;
};

/**
 * A stream of a check's output written where the step handed it reads it (`checkOutputFile`), its folder made first: the path.
 * @param home The store's root folder.
 * @param run The run.
 * @param step The name of the step handed it.
 * @param taskId The id of the check's task.
 * @param stream The stream.
 * @param text What the stream holds, as kept.
 */
export const checkOutputWritten = (home: string, run: Of, step: string, taskId: string, stream: 'stdout' | 'stderr', text: string) => {
  const file = checkOutputFile(artifactsDir(home, run, step), taskId, stream);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};

/** The file a join hands on what its parts concluded in. */
const partsFile = (home: string, run: Of, join: string) => path.join(artifactsDir(home, run, join), 'parts.json');

/**
 * What a join hands on, written whole: under a name of its own, then renamed over the file, so a reader sees all of it or none and a link
 * left at that name is replaced rather than followed.
 * @param home The store's root folder.
 * @param run The run of the join.
 * @param join The join's name.
 * @param text What it hands on.
 */
export const partsWritten = (home: string, run: Of, join: string, text: string) => {
  const file = partsFile(home, run, join);
  const temporary = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.rmSync(temporary, { force: true });
  fs.writeFileSync(temporary, text, { flag: 'wx' });
  fs.renameSync(temporary, file);
};

/**
 * What a join handed on (`partsWritten`), or null where it is gone or is no plain file.
 * @param home The store's root folder.
 * @param run The run of the join.
 * @param join The join's name.
 */
export const partsText = (home: string, run: Of, join: string) => {
  const file = partsFile(home, run, join);
  try {
    return fs.lstatSync(file).isFile() ? fs.readFileSync(file, 'utf8') : null;
  } catch {
    return null;
  }
};
