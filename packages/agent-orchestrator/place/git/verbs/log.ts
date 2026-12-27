/**
 * `log`: the commits a commit's history holds, the latest first, those that touched a path alone where one is given. Takes
 * `{ repo, commit, path, skip, most }`; answers `Logged`: the window asked, and whether there are more, known by asking git one commit
 * past it. A commit is told by its id, its author's name, never their address, when it was committed, in UTC, and its message.
 */
import { isDirectory, refused } from '../git.ts';
import { commitOf, Refused, refusing, textOf } from '../objects.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** How git prints a commit: its id, its author's name, when it was committed and its message, each closed by a NUL. */
const FORMAT = '--format=%H%x00%an%x00%cI%x00%B';

/** The verb's body. */
export function* log({ repo, commit, path, skip, most }: PlaceRequests['log']) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so no commit of it can be read`);
  return yield* refusing(
    (function* () {
      if ((yield* commitOf(repo, commit)) === undefined) throw new Refused(`${commit} names no commit in ${repo}`);
      const window = [`--skip=${skip}`, `--max-count=${most + 1}`];
      const touching = path === null ? [] : [path];
      const printed = yield* textOf(repo, ['log', '-z', '--no-show-signature', '--no-color', FORMAT, ...window, commit, '--', ...touching]);
      const fields = printed.split('\0');
      const commits = Array.from({ length: Math.floor(fields.length / 4) }, (_, i) => {
        const [id = '', author = '', date = '', message = ''] = fields.slice(4 * i, 4 * i + 4);
        return { commit: id, author, date: new Date(date).toISOString(), message: message.trimEnd() };
      });
      return { items: commits.slice(0, most), more: commits.length > most };
    })(),
  );
}
