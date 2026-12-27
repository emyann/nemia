/**
 * `log`: the commits a commit's history holds, the latest first, those that touched a path alone where one is given. Takes
 * `{ repo, commit, path, skip, most }`; answers `Logged`: the window asked, and whether there are more, known by asking git one commit
 * past it. A commit is told by its id, its author's name, never their address, when it was committed, in UTC, and its message. The time
 * is read as its seconds, since git prints a malformed time zone as a date nothing parses.
 */
import { isDirectory, refused } from '../git.ts';
import { commitOf, pathOf, Refused, refusing, textOf } from '../objects.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** How git prints a commit: its id, its author's name, the second it was committed and its message, each closed by a NUL. */
const FORMAT = '--format=%H%x00%an%x00%ct%x00%B';

/** The last second a date can say. */
const LAST_SECOND = 8_640_000_000_000;

/** The date of the second git printed: the epoch where it printed none, and no later than a date can say. */
const dateOf = (seconds: string) => new Date(Math.min(Number(seconds) || 0, LAST_SECOND) * 1000).toISOString();

/** The verb's body. */
export function* log({ repo, commit, path, skip, most }: PlaceRequests['log']) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so no commit of it can be read`);
  return yield* refusing(
    (function* () {
      if ((yield* commitOf(repo, commit)) === undefined) throw new Refused(`${commit} names no commit in ${repo}`);
      const window = [`--skip=${skip}`, `--max-count=${most + 1}`];
      const touching = path === null ? [] : [pathOf(path)];
      const printed = yield* textOf(
        repo,
        ['log', '-z', '--no-show-signature', '--no-color', FORMAT, ...window, commit, '--', ...touching],
        false,
      );
      const fields = printed.split('\0');
      const commits = Array.from({ length: Math.floor(fields.length / 4) }, (_, i) => {
        const [id = '', author = '', date = '', message = ''] = fields.slice(4 * i, 4 * i + 4);
        return { commit: id, author, date: dateOf(date), message: message.trimEnd() };
      });
      return { items: commits.slice(0, most), more: commits.length > most };
    })(),
  );
}
