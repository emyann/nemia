/**
 * `beside`: what a workspace's own programs need that lies outside it, asked as a step's session is filed, so a session its machine walls
 * is given it. Takes `{ workspace }`; answers `{ beside }`: the folder git keeps the repository in, written, since a commit in a worktree
 * writes there; and, read, each file git took its configuration from in that workspace, the files those include among them, and the
 * person's ignore file. Each is absolute, there and named once, by the name git reads it by, a link as the link; what lies inside the
 * workspace or the repository's folder is left out. A folder in no repository answers none. Refuses a `workspace` that is no directory.
 *
 * No credential is among them: a key and a credential helper's store are read by other programs, and the place names neither.
 */
import fs from 'node:fs';
import path from 'node:path';
import { git, gitSays, isDirectory, refused } from '../git.ts';
import type { PlaceAnswers, PlaceRequests } from '../../../src/place/place.ts';

/** One path beside a workspace, and whether its programs read it or write it. */
type Beside = PlaceAnswers['beside']['beside'][number];

/** Whether `file` is a regular file, a link to one included. */
const isFile = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

/** Whether `dir` holds `p`, or is it, by where the disk has them both. */
const holds = (dir: string, p: string) => {
  const rel = path.relative(fs.realpathSync(dir), fs.realpathSync(p));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
};

/** How git names a file as the origin of a value. */
const FILE_ORIGIN = 'file:';

/** The files git took a value from, off `git config --list --show-origin -z`: an origin, then a value, each closed by a NUL. */
const originsIn = (listed: string) =>
  listed
    .split('\0')
    .filter((said, i) => i % 2 === 0 && said.startsWith(FILE_ORIGIN))
    .map((said) => said.slice(FILE_ORIGIN.length));

/** The ignore file git reads for the person where they name none (`core.excludesFile`), as git finds it, `~` left for git to spell out. */
const ignoreFile = () => path.join(process.env.XDG_CONFIG_HOME || '~/.config', 'git', 'ignore');

/** The verb's body. */
export function* beside({ workspace }: PlaceRequests['beside']) {
  if (!isDirectory(workspace)) return refused(`${workspace} is not a directory, so nothing is beside it: name a workspace that is there`);
  const common = yield* gitSays(workspace, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (!common) return { beside: [] };
  const origins = originsIn(yield* git(workspace, ['config', '--list', '--show-origin', '-z']));
  const ignore = yield* git(workspace, ['config', '--type=path', '--default', ignoreFile(), '--get', 'core.excludesFile']);
  const files = [...new Set([...origins, ignore].map((file) => path.resolve(workspace, file)))];
  const read = files.filter((file) => isFile(file) && ![workspace, common].some((dir) => holds(dir, file)));
  return {
    beside: [
      ...(holds(workspace, common) ? [] : [{ path: path.resolve(common), access: 'write' } satisfies Beside]),
      ...read.map((file) => ({ path: file, access: 'read' }) satisfies Beside),
    ],
  };
}
