/**
 * The work folder of a folder run's step, listed for the run's page (`folderFiles`), and which paths the file routes take (`refusedPath`).
 * The files a step left in its files folder are the store's layer's to read (`store-files/read.verb.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { statUnder } from '../record/record.store.ts';
import { GIVEN, HANDED_CLOSEOUT, isRepositoryRun, type Run } from '../run.ts';
import { isFilePath } from '../artifacts/artifacts.ts';
import { typeOf } from './file-type.ts';
import { urlOf } from '../step-files/step-files.ts';

/** What each file route says of the path it takes: from where it reads, and where a path it serves is found. */
const ROUTE_WORDS = {
  step: {
    under: "a file under the step's folder",
    find: 'GET /api/runs/<run>/steps/<step>?include=files lists what its files folder holds, each file with the `url` the api serves it at.',
  },
  base: {
    under: "a file of the run's repository, from its root",
    find: 'Ask GET /api/runs/<run>/base/files/<file> with the path as the repository has it, encoded whole as one segment, its `/` as `%2F`.',
  },
  volume: {
    under: "a file or a folder of the volume's repository, from its root",
    find: 'GET /api/namespaces/<factory>/volumes/<volume>/files lists what the root holds, each entry by its path.',
  },
  gate: {
    under: "a file the step's gate lists, from the repository's root",
    find: "GET /api/runs/<run> lists the files of each step's gate, each with the address its `before` and its `after` are read at.",
  },
  changed: {
    under: "a picture a branch of the run changed, from the repository's root",
    find: "GET /api/runs/<run>/record?include=changed lists each branch's `pictures`, each with the address its `before` and its `after` are read at.",
  },
} as const;

/**
 * Why a path is not one the file routes serve, or null when it is (`isFilePath`): an absolute path, one with a `..`, a backslash or a NUL
 * in it, or an empty part, is refused before the disk is touched or the place is asked.
 * @param rel The path the route was asked for, from where it reads.
 * @param route Which route was asked, whose words the refusal says: a step's folder (`step`), a run's base (`base`),
 *   a volume's repository (`volume`), a gate's files (`gate`) or the pictures a run changed (`changed`).
 */
export function refusedPath(rel: string, route: keyof typeof ROUTE_WORDS) {
  if (!isFilePath(rel)) {
    return `\`${rel}\` is not the path of ${ROUTE_WORDS[route].under}: its parts are split at \`/\`, and none is empty, \`.\`, or has \`..\` or \`\\\` in it. ${ROUTE_WORDS[route].find}`;
  }
  return null;
}

/** A regular file directly in `dir` by `name`, without following a link: a link that leads out of the directory is not a file in it. */
function fileIn(dir: string, name: string) {
  const stat = fs.lstatSync(path.join(dir, name), { throwIfNoEntry: false });
  return stat?.isFile() ? stat : undefined;
}

/** Whether a path is a directory in its own right — a symlink to one is not, so a link the run did not make is listed as any link is. */
const isDirectory = (at: string) => {
  try {
    return fs.lstatSync(at).isDirectory();
  } catch {
    return false;
  }
};

/**
 * Everything a folder step's own folder holds, for a person who never opens a terminal: each regular file directly in `dir`, by name, where
 * the api serves it, its size and what the board does with it. Newest-looking first is not worth guessing at:
 * they are listed in name order, as a directory listing reads.
 *
 * What the route cannot serve is listed all the same, by its path alone, drawn as any path a closeout named that the api does not
 * serve here: a directory, a link (`fileIn` follows none), a name with a separator or `..` in it. A file inside a directory is served by
 * its path where a closeout names it, and is not listed here, which lists the folder's top alone — but a folder holding only `notes/`
 * is not an empty folder, and the
 * board, which turns an empty list into *the folder is empty*, would tell a person their step made nothing. A folder that is not
 * there is an empty list and no error — a step not filed yet has no folder. A folder that is there and cannot be read is neither:
 * the page is given the reason instead of the list, since *the folder is empty* would again say the step made nothing when the truth
 * is that nobody could look.
 *
 * Beside the closeout's `artifacts`, which are the files a step *named* and the run collected: these are what is in the folder,
 * named or not, which is the only way to see what a step left behind that it forgot to name.
 *
 * Two things are left out where the folder holds them. The run's own `closeout.json` (`HANDED_CLOSEOUT`), written for the steps
 * after it, which the page shows as the closeout. And the run's own `given/` directory, which the run copied in before the step
 * started — its inputs and a copy of each folder the step waits on (`givenPlan`). It is not what the step made, it is the same work
 * drawn twice for a fan-in child, and
 * listed it would stand in every folder of every run started with `--input`, so *the folder is empty* could never be said of a step
 * that made nothing. The name comes from the package, not spelled a second time here. A `given` that is not a directory is a step's
 * own file and is listed: what the run makes is a directory.
 * @param run The run, whose id the links name.
 * @param step The step's name.
 * @param dir The step's folder whose files are listed.
 */
export function folderFiles(run: Pick<Run, 'id'>, step: string, dir: string) {
  let names: string[];
  try {
    names = fs.readdirSync(dir).sort();
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return { files: [], error: code === 'ENOENT' ? null : `Its folder could not be read (${code ?? (e as Error).message}).` };
  }
  const files = names
    .filter((name) => !(name === GIVEN && isDirectory(path.join(dir, name))))
    .filter((name) => !(name === HANDED_CLOSEOUT && fileIn(dir, name)))
    .map((name) => {
      const here = path.join(dir, name);
      const stat = statUnder(dir, name);
      if (!stat) return { path: here, relativePath: name };
      return {
        path: here,
        relativePath: name,
        state: 'kept' as const,
        name,
        url: urlOf(run, step, 'files', name),
        kind: typeOf(name).kind,
        size: stat.size,
      };
    });
  return { files, error: null };
}

/**
 * The folder a step of a folder run works in, off the run's record (`folderPlace` made it): null for a step of a repository run, which
 * works on a branch, and for one the run has not filed yet, which has no folder.
 * @param run The run's record.
 * @param step The step's name.
 */
export const workFolderOf = (run: Run, step: string) => (isRepositoryRun(run) ? null : (run.steps[step]?.workspace ?? null));
