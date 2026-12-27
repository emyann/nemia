/**
 * `read`: what each commit asked holds at each path asked, read in git's object store alone, which touches no checkout. Takes
 * `{ repo, at, paths, most }`, the paths from the repository's root, each as written and never a pattern; answers `{ at }`: for each
 * commit asked, by the name it was asked by, null where git has none, else what is at each path (`PathAt`). A file is given with its
 * blob's id, which names its content whatever the path or the commit, its size, and its bytes where it is no larger than `most`.
 *
 * The kind is the entry's mode in its tree, since git calls a link's object a blob as it does a file's; no link is followed, so a path
 * through one is absent. Git is started twice for each commit and once more for every file's bytes together, however many paths are asked.
 */
import { isDirectory, refused } from '../git.ts';
import { bytesOf, commitOf, Refused, refusing, textOf } from '../objects.ts';
import type { PathAt, PlaceRequests } from '../../../src/place/place.ts';

/** What a tree holds at a path: its kind, and a file's id and size. */
export type Entry =
  | { readonly kind: Exclude<PathAt['kind'], 'file'> }
  | { readonly kind: 'file'; readonly id: string; readonly size: number };

/** The kind of a tree's entry by its mode, for each mode that is no file's. */
export const KIND_OF: Readonly<Record<string, Exclude<PathAt['kind'], 'file'>>> = {
  '040000': 'directory',
  '120000': 'link',
  '160000': 'other',
};

/** One entry of `ls-tree -z -l`: its mode, its type, its id, its size (`-` for what is no blob), then a tab and its path. */
const ENTRY = /^(\d{6}) \w+ ([0-9a-f]+) +(\d+|-)\t([^]*)$/;

/**
 * Each path `ls-tree` listed, with what is there.
 * @param listed What `ls-tree -z -l` printed.
 */
export const entriesIn = (listed: string) =>
  new Map(
    listed
      .split('\0')
      .filter(Boolean)
      .map((line) => {
        const [, mode, id, size, path] = ENTRY.exec(line) ?? [];
        if (mode === undefined || id === undefined || path === undefined)
          throw new Refused(`git's ls-tree printed an entry that does not read: ${line}`);
        const kind = KIND_OF[mode];
        return [path, kind === undefined ? { kind: 'file', id, size: Number(size) } : { kind }] satisfies [string, Entry];
      }),
  );

/** What `commit` holds at each of `paths`: `ls-tree` lists the root where no path is asked, so it is then not run. */
function* entriesAt(repo: string, commit: string, paths: readonly string[]) {
  const named = paths.filter(Boolean);
  if (!named.length) return new Map<string, Entry>();
  return entriesIn(yield* textOf(repo, ['ls-tree', '-z', '-l', '-t', '--full-tree', commit, '--', ...named]));
}

/** The bytes of each blob of `ids`, cut from what one `cat-file --batch` printed: a line naming the blob and its size, then its bytes. */
function* contentsOf(repo: string, ids: readonly string[]) {
  const contents = new Map<string, Uint8Array>();
  if (!ids.length) return contents;
  const out = yield* bytesOf(repo, ['cat-file', '--batch'], ids.map((id) => `${id}\n`).join(''));
  let at = 0;
  for (const id of ids) {
    const from = out.indexOf('\n', at) + 1;
    const [named, type, size] = out.toString('utf8', at, Math.max(at, from - 1)).split(' ');
    if (named !== id || type !== 'blob') throw new Refused(`git's cat-file printed no blob ${id}`);
    const to = from + Number(size);
    contents.set(id, out.subarray(from, to));
    at = to + 1;
  }
  return contents;
}

/** What is at each path of each commit git has. */
function* held({ repo, at, paths, most }: PlaceRequests['read']) {
  const read = new Map<string, Map<string, Entry> | null>();
  for (const rev of new Set(at)) {
    const commit = yield* commitOf(repo, rev);
    read.set(rev, commit ? yield* entriesAt(repo, commit, paths) : null);
  }
  const entryOf = (entries: Map<string, Entry>, path: string) => entries.get(path) ?? ({ kind: 'absent' } satisfies Entry);
  const asked = [...read.values()].flatMap((entries) => (entries ? paths.map((path) => entryOf(entries, path)) : []));
  const wanted = asked.flatMap((entry) => (entry.kind === 'file' && most !== null && entry.size <= most ? [entry.id] : []));
  const contents = yield* contentsOf(repo, [...new Set(wanted)]);
  const pathAt = (entry: Entry) => (entry.kind === 'file' ? { ...entry, bytes: contents.get(entry.id) ?? null } : entry) satisfies PathAt;
  return {
    at: Object.fromEntries(
      [...read].map(([rev, entries]) => [rev, entries && Object.fromEntries(paths.map((path) => [path, pathAt(entryOf(entries, path))]))]),
    ),
  };
}

/** The verb's body. */
export function* read(request: PlaceRequests['read']) {
  if (!isDirectory(request.repo)) return refused(`${request.repo} is not a directory, so no file of a commit in it can be read`);
  return yield* refusing(held(request));
}
