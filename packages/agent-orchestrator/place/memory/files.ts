/**
 * The verbs of the test place that read one repository's files and history at a commit: `locate`, `list`, `search` and `log`, each
 * over what the place holds (`Held`) and answering as its twin of the git place does for a repository it holds, refusing in its own
 * words. A search's expression is JavaScript's, where git's is an extended one: a walk uses what both read alike.
 */
import { checkoutAt, headOf } from './acts.ts';
import { isDirectory } from './disk.ts';
import { noRepository, refused, type Reply } from './reads.ts';
import { commitAt, kindIn, within, type Held, type Repository, type Tree } from './world.ts';
import type { ListedEntry, PlaceRequests } from '../../src/place/place.ts';

/** What the test place says of each commit's author: it holds none. */
const AUTHOR = 'test place';

/** The commit `ref` names, with the whole name it was found by: a tag, a branch, a commit's id, then a branch of its remote. */
function named(repo: Repository, ref: string) {
  const known = [
    ...[...repo.tags].map(([name, id]) => ({ whole: `refs/tags/${name}`, name, id })),
    ...[...repo.branches].map(([name, id]) => ({ whole: `refs/heads/${name}`, name, id })),
    ...[...(repo.follows?.seen ?? [])].map(([name, id]) => ({ whole: `refs/remotes/origin/${name}`, name, id })),
  ];
  const found = known.find((one) => one.name === ref || one.whole === ref);
  return found ?? (repo.commits.has(ref) ? { whole: null, id: ref } : { whole: null, id: null });
}

/** `locate`: the commit a name stands for, the branch the repository's own folder is on where none is given. */
export function locate(held: Held, { repo: dir, ref }: PlaceRequests['locate']) {
  const at = isDirectory(dir) ? checkoutAt(held, dir) : undefined;
  if (!at) return refused(noRepository(dir)) satisfies Reply<'locate'>;
  const { repo, checkout } = at;
  const whole = `refs/heads/${checkout.branch}`;
  if (ref !== null && ref !== checkout.branch && ref !== whole) {
    const found = named(repo, ref);
    return { commit: found.id, ref: found.whole, base: false, remote: false } satisfies Reply<'locate'>;
  }
  const head = headOf(repo, checkout);
  const follows = repo.follows?.branch === checkout.branch ? repo.follows : undefined;
  const tip = follows?.seen.get(checkout.branch);
  return {
    commit: tip !== undefined && within(repo, head, tip) ? tip : head,
    ref: whole,
    base: true,
    remote: follows !== undefined,
  } satisfies Reply<'locate'>;
}

/** The commit `commit` of the repository at `dir`, or the refusal where there is none. */
function heldAt(held: Held, dir: string, commit: string) {
  const repo = isDirectory(dir) ? checkoutAt(held, dir)?.repo : undefined;
  const at = repo && commitAt(repo, commit);
  return at ? { repo, commit: at } : refused(repo ? `${commit} names no commit of ${dir}` : noRepository(dir));
}

/** `text` as an expression that matches it alone. */
const literally = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** Whether the pattern `match` names a path, as git reads one: `*` and `?` stay within a folder, and `**` crosses them. */
function matcherOf(match: string) {
  const source = match.replace(/\*\*\/|\*\*|[*?]|\[[^\]]*\]|[^]/g, (part) => {
    if (part === '**/') return '(?:.*/)?';
    if (part === '**') return '.*';
    if (part === '*') return '[^/]*';
    if (part === '?') return '[^/]';
    return part.length > 1 ? part.replace(/^\[!/, '[^') : literally(part);
  });
  const whole = new RegExp(`^${source}$`, 's');
  return (path: string) => whole.test(path) || path.startsWith(`${match}/`);
}

/** One path of `tree` as `list` answers it. */
const entryAt = (tree: Tree, path: string) => {
  const text = tree[path];
  return (text === undefined
    ? { path, kind: 'directory', size: null }
    : { path, kind: 'file', size: Buffer.byteLength(text) }) satisfies ListedEntry as ListedEntry;
};

/** Orders two names by their bytes. */
const byBytes = (a: string, b: string) => Buffer.compare(Buffer.from(a), Buffer.from(b));

/** The paths directly in the folder `path` of `tree`, null for its root, in git's order, which reads a folder's name as closed by `/`. */
function directlyIn(tree: Tree, path: string | null) {
  const prefix = path === null ? '' : `${path}/`;
  const names = Object.keys(tree)
    .filter((file) => file.startsWith(prefix))
    .map((file) => file.slice(prefix.length).replace(/\/.*$/s, '/'));
  return [...new Set(names)].sort(byBytes).map((name) => `${prefix}${name.replace(/\/$/, '')}`);
}

/** `list`: a folder's entries, or the files a pattern names. */
export function list(held: Held, { repo: dir, commit, path, match, skip, most }: PlaceRequests['list']) {
  const at = heldAt(held, dir, commit);
  if ('refused' in at) return at satisfies Reply<'list'>;
  const { tree } = at.commit;
  const kind = path === null ? 'directory' : kindIn(tree, path);
  if (kind !== 'directory') return { at: kind } satisfies Reply<'list'>;
  const paths = match === null ? directlyIn(tree, path) : Object.keys(tree).filter(matcherOf(match)).sort(byBytes);
  return {
    at: 'directory',
    items: paths.slice(skip, skip + most).map((one) => entryAt(tree, one)),
    total: paths.length,
  } satisfies Reply<'list'>;
}

/** `search`: the lines that match, by path then line. */
export function search(held: Held, request: PlaceRequests['search']) {
  const { repo: dir, commit, pattern, fixed, ignoreCase, match, skip, most } = request;
  const at = heldAt(held, dir, commit);
  if ('refused' in at) return at satisfies Reply<'search'>;
  const source = fixed ? literally(pattern) : pattern;
  try {
    const expression = new RegExp(source, ignoreCase ? 'i' : '');
    const items = Object.entries(at.commit.tree)
      .filter(([path]) => match === null || matcherOf(match)(path))
      .sort(([a], [b]) => byBytes(a, b))
      .flatMap(([path, text]) =>
        (text === '' ? [] : text.replace(/\n$/, '').split('\n')).map((line, i) => ({ path, line: i + 1, text: line })),
      )
      .filter((line) => expression.test(line.text))
      .map((line) => ({ ...line, text: line.text.replace(/\r$/, '') }));
    return { items: items.slice(skip, skip + most), total: items.length } satisfies Reply<'search'>;
  } catch (err) {
    return refused(`${pattern} is no expression: ${String(err)}`) satisfies Reply<'search'>;
  }
}

/** Every commit `id` follows, itself first, the latest made first, which their ids count. */
function historyOf(repo: Repository, id: string) {
  return [...repo.commits.values()].filter((commit) => within(repo, commit.id, id)).sort((a, b) => byBytes(b.id, a.id));
}

/** The files of `tree` at `path` or under it, as one text to compare. */
const holding = (tree: Tree, path: string) =>
  JSON.stringify(
    Object.entries(tree)
      .filter(([file]) => file === path || file.startsWith(`${path}/`))
      .sort(([a], [b]) => byBytes(a, b)),
  );

/** `log`: the commits a commit's history holds, those that changed `path` against each commit they follow where one is given. */
export function log(held: Held, { repo: dir, commit, path, skip, most }: PlaceRequests['log']) {
  const at = heldAt(held, dir, commit);
  if ('refused' in at) return at satisfies Reply<'log'>;
  const { repo } = at;
  const touched = ({ tree, parents }: (typeof at)['commit']) =>
    path === null ||
    (parents.length === 0
      ? holding(tree, path) !== '[]'
      : parents.every((id) => holding(tree, path) !== holding(repo.commits.get(id)?.tree ?? {}, path)));
  const commits = historyOf(repo, at.commit.id).filter(touched);
  return {
    items: commits.slice(skip, skip + most).map(({ id, message }) => ({
      commit: id,
      author: AUTHOR,
      date: new Date(Number.parseInt(id.slice(0, 7), 16) * 1000).toISOString(),
      message,
    })),
    more: commits.length > skip + most,
  } satisfies Reply<'log'>;
}
