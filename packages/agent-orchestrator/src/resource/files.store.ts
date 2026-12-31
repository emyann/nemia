/**
 * The work folder of a folder run's step (`workFolderOf`), and which paths the file routes take (`refusedPath`). The files a step left in
 * its files folder are the store's layer's to read (`store-files/read.verb.ts`).
 */
import { isRepositoryRun, type Run } from '../run.ts';
import { isFilePath } from '../artifacts/artifacts.ts';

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

/**
 * The folder a step of a folder run works in, off the run's record (`folderPlace` made it): null for a step of a repository run, which
 * works on a branch, and for one the run has not filed yet, which has no folder.
 * @param run The run's record.
 * @param step The step's name.
 */
export const workFolderOf = (run: Run, step: string) => (isRepositoryRun(run) ? null : (run.steps[step]?.workspace ?? null));
