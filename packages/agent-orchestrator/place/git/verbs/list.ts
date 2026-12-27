/**
 * `list`: what a commit holds in one folder, or the files of it a pattern names across every folder, read in git's object store alone, so
 * a file no commit has is never answered. Takes `{ repo, commit, path, match, skip, most }`; answers `Listed`: the window asked, by path
 * in git's order, and how many there are. A folder's entries are read with their sizes in one command; a pattern's files by comparing the
 * commit with the empty tree, whose id is the repository's own to say, and the sizes of the window's alone.
 */
import { isDirectory, refused } from '../git.ts';
import { bytesOf, commitOf, patternOf, Refused, refusing, textOf } from '../objects.ts';
import { entriesIn, KIND_OF, type Entry } from './read.ts';
import type { ListedEntry, PlaceRequests } from '../../../src/place/place.ts';

type Asked = PlaceRequests['list'];

/** An entry as the place answers it. */
const itemOf = ([path, entry]: readonly [string, Entry]) =>
  ({ path, kind: entry.kind === 'absent' ? 'other' : entry.kind, size: entry.kind === 'file' ? entry.size : null }) satisfies ListedEntry;

/** The entries of one folder of `commit`, the root where `path` is null; or what is at `path`, where that is no folder. */
function* folderOf({ repo, commit, path, skip, most }: Asked) {
  const tree = ['ls-tree', '-z', '-l', '--full-tree', commit];
  if (path !== null) {
    const at = entriesIn(yield* textOf(repo, [...tree, '--', path])).get(path)?.kind ?? 'absent';
    if (at !== 'directory') return { at };
  }
  const entries = [...entriesIn(yield* textOf(repo, path === null ? tree : [...tree, '--', `${path}/`]))];
  return { at: 'directory' as const, items: entries.slice(skip, skip + most).map(itemOf), total: entries.length };
}

/** The size of each blob of `ids`, by its id. */
function* sizesOf(repo: string, ids: readonly string[]) {
  if (!ids.length) return new Map<string, number>();
  const out = yield* bytesOf(repo, ['cat-file', '--batch-check=%(objectname) %(objectsize)'], ids.map((id) => `${id}\n`).join(''));
  return new Map(
    out
      .toString('utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split(' '))
      .map(([id = '', size]) => [id, Number(size)] as const),
  );
}

/** The files of `commit` the pattern `match` names, in every folder. */
function* matchedBy({ repo, commit, skip, most }: Asked, match: string) {
  const empty = (yield* bytesOf(repo, ['hash-object', '-t', 'tree', '--stdin'], '')).toString('utf8').trim();
  const compared = ['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', '--ignore-submodules=none', empty, commit];
  const tokens = (yield* textOf(repo, [...compared, '--', patternOf(match)], false)).split('\0').filter(Boolean);
  const files = Array.from({ length: tokens.length / 2 }, (_, i) => {
    const [, mode = '', , id = ''] = (tokens[2 * i] ?? '').split(' ');
    return { path: tokens[2 * i + 1] ?? '', kind: KIND_OF[mode] ?? ('file' as const), id };
  });
  const window = files.slice(skip, skip + most);
  const sizes = yield* sizesOf(
    repo,
    window.filter((file) => file.kind === 'file').map((file) => file.id),
  );
  const items = window.map(({ path, kind, id }) => itemOf([path, kind === 'file' ? { kind, id, size: sizes.get(id) ?? 0 } : { kind }]));
  return { at: 'directory' as const, items, total: files.length };
}

/** The verb's body. */
export function* list(request: Asked) {
  const { repo, commit, match } = request;
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so no file of a commit in it can be listed`);
  return yield* refusing(
    (function* () {
      if ((yield* commitOf(repo, commit)) === undefined) throw new Refused(`${commit} names no commit in ${repo}`);
      return match === null ? yield* folderOf(request) : yield* matchedBy(request, match);
    })(),
  );
}
