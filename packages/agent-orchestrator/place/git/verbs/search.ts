/**
 * `search`: the lines of a commit's text files that match, read in git's object store alone, so a change no commit has is never answered.
 * Takes `{ repo, commit, pattern, fixed, ignoreCase, match, skip, most }`; answers `Searched`: the window asked, by path then line, and
 * how many lines match in all, each with no line end. A binary file and a link are not searched.
 *
 * Git is asked twice, so a pattern that matches everything never brings a whole repository's text here: how many lines of each file
 * match, then the lines of the files the window falls in, no more of each than the window reaches. A pattern git does not read as an
 * expression is refused in git's words.
 */
import { failedWords, Failed, isDirectory, refused, type Ran } from '../git.ts';
import { command, commitOf, EVERY_PATH, pathOf, patternOf, Refused, refusing } from '../objects.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

type Asked = PlaceRequests['search'];

/** One file's count as `grep -c -z` prints it: the commit and the path, then the count. */
const COUNT = /([^\0]*)\0(\d+)\n/g;

/** One line as `grep -n -z` prints it: the commit and the path, the line's number, then its text. */
const LINE = /([^\0]*)\0(\d+)\0([^\n]*)\n/g;

/** What git's grep of `request` prints with `options`, over `paths`: nothing where no line matches, which git says by exiting 1. */
function* grepped({ repo, commit, pattern, fixed, ignoreCase }: Asked, options: readonly string[], paths: readonly string[]) {
  const reads = ['grep', '-z', '-I', '--full-name', '--no-color', '--no-recurse-submodules', '--no-column', fixed ? '-F' : '-E'];
  const asked = command(
    repo,
    [...reads, ...(ignoreCase ? ['-i'] : []), ...options, '-e', pattern, commit, '--', ...paths],
    undefined,
    false,
  );
  const ran: Ran = yield asked;
  if (ran.status === 0 && !ran.error) return ran.stdout.toString('utf8');
  if (ran.status === 1 && !ran.error && ran.stderr.trim() === '') return '';
  const failed = new Failed(asked, ran);
  if (failed.status === null) throw failed;
  throw new Refused(`git grep failed: ${failedWords(failed)}`);
}

/** The files the window falls in, in order, and how many matching lines of the first come before it. */
function reached(counts: readonly { readonly path: string; readonly count: number }[], skip: number, most: number) {
  const paths: string[] = [];
  let before = 0;
  let offset = 0;
  for (const { path, count } of counts) {
    if (before + count > skip && before < skip + most) {
      if (!paths.length) offset = skip - before;
      paths.push(path);
    }
    before += count;
  }
  return { paths, offset, total: before };
}

/** The verb's body. */
export function* search(request: Asked) {
  const { repo, commit, match, skip, most } = request;
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so no file of a commit in it can be searched`);
  return yield* refusing(
    (function* () {
      if ((yield* commitOf(repo, commit)) === undefined) throw new Refused(`${commit} names no commit in ${repo}`);
      const opens = commit.length + 1;
      const counted = yield* grepped(request, ['-c'], [match === null ? EVERY_PATH : patternOf(match)]);
      const counts = [...counted.matchAll(COUNT)].map(([, path = '', count]) => ({ path: path.slice(opens), count: Number(count) }));
      const { paths, offset, total } = reached(counts, skip, most);
      if (!paths.length) return { items: [], total };
      const found = yield* grepped(request, ['-n', '-m', String(offset + most)], paths.map(pathOf));
      const items = [...found.matchAll(LINE)]
        .slice(offset, offset + most)
        .map(([, path = '', line, text = '']) => ({ path: path.slice(opens), line: Number(line), text: text.replace(/\r$/, '') }));
      return { items, total };
    })(),
  );
}
