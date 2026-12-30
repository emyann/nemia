/**
 * The place's contract, as walks: `WALKS` holds, for every verb of `PLACE_VERBS`, the sequences a place is asked and the one answer each
 * must give (`says`), written once and run on both the git place and the test place (`walksOn`), so the stand-in is held to what git
 * says. A walk is written against a `Side`, a place and the handle on its repositories, in a scratch `area` of its own.
 *
 * What a walk answers is compared as `told` tells it: each commit by the order it is first named, the area as `<area>`, a refusal
 * as `{ refused: true }` and an unread answer by its verb alone, since the two places word them their own way. `unwalked` names a verb
 * with no walk, and `failing` the walks of a verb a side does not say: a stand-in that lies fails one.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { World } from '../place/memory/index.ts';
import type { Place } from '../src/place/place.store.ts';
import type { PathAt, PlaceOutcome, PlaceRequests, PlaceVerb } from '../src/place/place.ts';
import { scratch } from 'test-kit/scratch';

/** One side of the contract: a place, and the handle on the repositories it answers of. */
export type Side = { readonly place: Place; readonly world: World };

/** One walk: what it shows, the sequence it asks of a side in `area`, and the one answer both sides give, as `told` tells it. */
export type Walk = { readonly name: string; readonly walk: (side: Side, area: string) => unknown; readonly says: unknown };

/** The folders in a directory that are a place's own, and no part of its files. */
const OWN = new Set(['.git', '.test-place']);

/** The files of `dir` by path, in folders too, without a place's own. */
function filesIn(dir: string) {
  const files: Record<string, string> = {};
  const read = (at: string, prefix: string) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      if (OWN.has(entry.name)) continue;
      if (entry.isDirectory()) read(path.join(at, entry.name), `${prefix}${entry.name}/`);
      else files[`${prefix}${entry.name}`] = fs.readFileSync(path.join(at, entry.name), 'utf8');
    }
  };
  read(dir, '');
  return files satisfies Record<string, string>;
}

/** What `told` knows as it reads: the area, and each commit's name by the order it was first read. */
type Telling = { readonly area: string; readonly commits: Map<string, string> };

/** A string as both sides say it: the area as `<area>`, and each commit id as the name of its first reading. */
const toldText = (text: string, telling: Telling) =>
  text.replaceAll(telling.area, '<area>').replace(/\b[0-9a-f]{40}\b/g, (id) => {
    if (!telling.commits.has(id)) telling.commits.set(id, `commit-${telling.commits.size + 1}`);
    return telling.commits.get(id)!;
  });

/** `value` as both sides say it, its keys read in order: see the file's head. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function toldOf(value: unknown, telling: Telling): unknown {
  if (typeof value === 'string') return toldText(value, telling);
  if (Array.isArray(value)) return value.map((one) => toldOf(one, telling));
  if (typeof value !== 'object' || value === null) return value;
  const fields = value as Record<string, unknown>;
  if (typeof fields.refused === 'string') return { refused: true };
  if (typeof fields.unread === 'object' && fields.unread !== null) return { unread: (fields.unread as { verb?: unknown }).verb };
  return Object.fromEntries(
    Object.keys(fields)
      .sort()
      .map((key) => [toldText(key, telling), toldOf(fields[key], telling)]),
  );
}

/** What a walk answered in `area`, as both sides say it. */
const told = (value: unknown, area: string) => toldOf(value, { area: fs.realpathSync(area), commits: new Map() }) satisfies unknown;

/** A repository at `<area>/repo` holding `files`, and its first commit. */
function repoIn({ world }: Side, area: string, files: Record<string, string> = { 'a.txt': 'one\n' }) {
  const root = path.join(area, 'repo');
  fs.mkdirSync(root);
  return { root, base: world.repository(root, files) };
}

/**
 * A workspace of `root` at `<area>/ws/<step>` for the leaf `<step>` of the run `r`, cut from `from` with `also` merged in: the request,
 * the branch it is on (`name`, as both places name it, `wf/r/<step>`), and its outcome.
 */
function cut({ place }: Side, area: string, root: string, step: string, from = 'main', also: readonly string[] = []) {
  const request = { repo: root, at: path.join(area, 'ws', step), run: 'r', leaf: step, from, also };
  const made = place.askNow('make', request);
  return { ...request, name: 'answer' in made ? made.answer.branch : `wf/r/${step}`, made };
}

/** The answer of `outcome`, which is one. */
function answerOf<V extends PlaceVerb>(outcome: PlaceOutcome<V>) {
  assert.ok('answer' in outcome, `an answer was expected, not ${JSON.stringify(outcome)}`);
  return outcome.answer;
}

/** `open` of `root`: its repository, its branch and its commit, or the refusal. */
function opened({ place }: Side, root: string) {
  const outcome = place.askNow('open', { root, isolate: false });
  return ('answer' in outcome ? outcome.answer : outcome) satisfies unknown;
}

/** `standing` of `branches` in `root` against main. */
const stand = ({ place }: Side, root: string, branches: PlaceRequests['standing']['branches'] = []) =>
  place.askNow('standing', { repo: root, base: 'main', branches });

/** The lines a diff adds and takes away, without the lines that name its two files. */
const changedLines = (diff: string) => diff.split('\n').filter((l) => /^[+-]/.test(l) && !/^(\+\+\+|---) /.test(l)) satisfies string[];

/** A trial as both sides say it: what is not known, in no place's words. */
const triedOf = (trials: PlaceOutcome<'trial'>) =>
  ('answer' in trials
    ? { ...trials.answer, trials: trials.answer.trials.map((t) => ('unknown' in t ? { unknown: true } : t)) }
    : trials) satisfies unknown;

/** A repository whose `work` branch adds `b.txt`, and `clash` and main each change `a.txt` their own way. */
function forked(side: Side, area: string) {
  const { root, base } = repoIn(side, area);
  const work = side.world.branch(root, 'work', { 'b.txt': 'two\n' });
  const clash = side.world.branch(root, 'clash', { 'a.txt': 'theirs\n' });
  const main = side.world.branch(root, 'main', { 'a.txt': 'ours\n' });
  return { root, base, work, clash, main };
}

const ROOT: readonly Walk[] = [
  {
    name: 'a repository, a folder inside it and a workspace cut from it each answer the repository, and a folder in none answers null',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      fs.mkdirSync(path.join(root, 'deep', 'er'), { recursive: true });
      const { at } = cut(side, area, root, 'one');
      fs.mkdirSync(path.join(at, 'inner'));
      fs.mkdirSync(path.join(area, 'plain'));
      const of = (dir: string) => side.place.askNow('root', { dir });
      return {
        itself: of(root),
        inside: of(path.join(root, 'deep', 'er')),
        workspace: of(at),
        insideWorkspace: of(path.join(at, 'inner')),
        plain: of(path.join(area, 'plain')),
      };
    },
    says: {
      inside: { answer: { root: '<area>/repo' } },
      insideWorkspace: { answer: { root: '<area>/repo' } },
      itself: { answer: { root: '<area>/repo' } },
      plain: { answer: { root: null } },
      workspace: { answer: { root: '<area>/repo' } },
    },
  },
  {
    name: 'REFUSED: a path that is no directory has no root',
    walk: (side, area) => {
      fs.writeFileSync(path.join(area, 'file'), '');
      return [side.place.askNow('root', { dir: path.join(area, 'none') }), side.place.askNow('root', { dir: path.join(area, 'file') })];
    },
    says: [{ refused: true }, { refused: true }],
  },
];

const OPEN: readonly Walk[] = [
  {
    name: 'a repository answers its root, the branch and the commit it is on',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      return { base, opened: opened(side, root) };
    },
    says: { base: 'commit-1', opened: { baseRef: 'commit-1', branch: 'main', repo: '<area>/repo' } },
  },
  {
    name: 'REFUSED: a path that is no directory, and a directory that is no repository',
    walk: (side, area) => [opened(side, path.join(area, 'none')), opened(side, area)],
    says: [{ refused: true }, { refused: true }],
  },
];

/** A clone of `root` at `<area>/<name>`, made by the place. */
function cloneOf({ place }: Side, area: string, root: string, name = 'clone') {
  const into = path.join(area, name);
  answerOf(place.askNow('clone', { url: `file://${root}`, into }));
  return into;
}

/** `follow` of `repo`, its message read as whether there is one: the two places word it their own way. */
function followed({ place }: Side, repo: string) {
  const outcome = place.askNow('follow', { repo });
  if (!('answer' in outcome) || !('message' in outcome.answer)) return outcome satisfies unknown;
  const { message, ...rest } = outcome.answer;
  return { answer: { ...rest, said: message.length > 0 } } satisfies unknown;
}

const FOLLOW: readonly Walk[] = [
  {
    name: "a clone is up to date with its origin's branch, fast-forwarded to it once it moves, files and all, and up to date again",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const clone = cloneOf(side, area, root);
      const first = followed(side, clone);
      const moved = side.world.branch(root, 'main', { 'a.txt': 'two\n', 'b.txt': 'new\n' });
      const forward = followed(side, clone);
      return { base, moved, first, forward, files: filesIn(clone), head: side.world.head(clone), again: followed(side, clone) };
    },
    says: {
      again: { answer: { state: 'up-to-date', upstream: 'origin/main' } },
      base: 'commit-1',
      files: { 'a.txt': 'two\n', 'b.txt': 'new\n' },
      first: { answer: { state: 'up-to-date', upstream: 'origin/main' } },
      forward: { answer: { from: 'commit-1', state: 'fast-forwarded', to: 'commit-2', upstream: 'origin/main' } },
      head: 'commit-2',
      moved: 'commit-2',
    },
  },
  {
    name: 'a clone with commits of its own is ahead, and left as it is once its origin moves too; one with a change not committed, to a file its origin did not change, is left, the change kept',
    walk: (side, area) => {
      const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'b.txt': 'one\n' });
      const own = cloneOf(side, area, root, 'own');
      const dirty = cloneOf(side, area, root, 'dirty');
      fs.writeFileSync(path.join(own, 'c.txt'), 'mine\n');
      const mine = side.world.commit(own, 'mine');
      const ahead = followed(side, own);
      fs.writeFileSync(path.join(dirty, 'b.txt'), 'edited\n');
      const moved = side.world.branch(root, 'main', { 'a.txt': 'two\n' });
      return {
        mine,
        moved,
        ahead,
        diverged: followed(side, own),
        ownHead: side.world.head(own),
        uncommitted: followed(side, dirty),
        dirtyHead: side.world.head(dirty),
        dirtyFiles: filesIn(dirty),
      };
    },
    says: {
      ahead: { answer: { state: 'ahead', upstream: 'origin/main' } },
      dirtyFiles: { 'a.txt': 'one\n', 'b.txt': 'edited\n' },
      dirtyHead: 'commit-1',
      diverged: { answer: { said: true, state: 'left', upstream: 'origin/main' } },
      mine: 'commit-2',
      moved: 'commit-3',
      ownHead: 'commit-2',
      uncommitted: { answer: { said: true, state: 'left', upstream: 'origin/main' } },
    },
  },
  {
    name: 'a repository no clone made follows nothing, and is left as it is',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      return { base, followed: followed(side, root), head: side.world.head(root) };
    },
    says: { base: 'commit-1', followed: { answer: { state: 'no-upstream' } }, head: 'commit-1' },
  },
  {
    name: 'REFUSED: a path that is no directory, and a directory that is no repository',
    walk: (side, area) => [followed(side, path.join(area, 'none')), followed(side, area)],
    says: [{ refused: true }, { refused: true }],
  },
];

/** `locate` of `ref` in `repo`, the base branch where none is given. */
const located = ({ place }: Side, repo: string, ref: string | null = null) => place.askNow('locate', { repo, ref }) satisfies unknown;

const LOCATE: readonly Walk[] = [
  {
    name: 'no name and the name of the branch the folder is on are the base branch; another branch, a tag and a commit are each read as named, and a name nothing has is none',
    walk: (side, area) => {
      const { root, base, work, main } = forked(side, area);
      side.world.tag(root, 'v1', base);
      const of = (ref: string | null) => located(side, root, ref);
      return {
        base,
        work,
        main,
        none: of(null),
        named: of('main'),
        branch: of('work'),
        tag: of('v1'),
        commit: of(base),
        missing: of('gone'),
      };
    },
    says: {
      base: 'commit-1',
      branch: { answer: { base: false, commit: 'commit-2', ref: 'refs/heads/work', remote: false } },
      commit: { answer: { base: false, commit: 'commit-1', ref: null, remote: false } },
      main: 'commit-3',
      missing: { answer: { base: false, commit: null, ref: null, remote: false } },
      named: { answer: { base: true, commit: 'commit-3', ref: 'refs/heads/main', remote: false } },
      none: { answer: { base: true, commit: 'commit-3', ref: 'refs/heads/main', remote: false } },
      tag: { answer: { base: false, commit: 'commit-1', ref: 'refs/tags/v1', remote: false } },
      work: 'commit-2',
    },
  },
  {
    name: "a clone's base branch is its remote's commit where the clone is only behind it, and its own where it is ahead or has diverged",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const [behind, own] = [cloneOf(side, area, root, 'behind'), cloneOf(side, area, root, 'own')];
      fs.writeFileSync(path.join(own, 'c.txt'), 'mine\n');
      const mine = side.world.commit(own, 'mine');
      const ahead = located(side, own);
      const moved = side.world.branch(root, 'main', { 'a.txt': 'two\n' });
      const before = located(side, behind);
      for (const repo of [behind, own]) answerOf(side.place.askNow('fetch', { repo }));
      return { base, mine, moved, ahead, before, behind: located(side, behind), diverged: located(side, own) };
    },
    says: {
      ahead: { answer: { base: true, commit: 'commit-1', ref: 'refs/heads/main', remote: true } },
      base: 'commit-2',
      behind: { answer: { base: true, commit: 'commit-3', ref: 'refs/heads/main', remote: true } },
      diverged: { answer: { base: true, commit: 'commit-1', ref: 'refs/heads/main', remote: true } },
      mine: 'commit-1',
      moved: 'commit-3',
      before: { answer: { base: true, commit: 'commit-2', ref: 'refs/heads/main', remote: true } },
    },
  },
  {
    name: "a branch the clone holds of its remote alone is found by the remote's name for it",
    walk: (side, area) => {
      const { root, work } = forked(side, area);
      return { work, found: located(side, cloneOf(side, area, root), 'work') };
    },
    says: { found: { answer: { base: false, commit: 'commit-1', ref: 'refs/remotes/origin/work', remote: false } }, work: 'commit-1' },
  },
  {
    name: 'REFUSED: a name that opens with a dash or a caret is a name nothing has, and a folder that is no repository is refused',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      return [located(side, root, '--all'), located(side, root, '^main'), located(side, area), located(side, path.join(area, 'none'))];
    },
    says: [
      { answer: { base: false, commit: null, ref: null, remote: false } },
      { answer: { base: false, commit: null, ref: null, remote: false } },
      { refused: true },
      { refused: true },
    ],
  },
];

/** `fetch` of `repo`, its message read as whether there is one. */
function fetchedOf({ place }: Side, repo: string) {
  const outcome = place.askNow('fetch', { repo });
  if (!('answer' in outcome) || !('message' in outcome.answer)) return outcome satisfies unknown;
  return { answer: { state: outcome.answer.state, said: outcome.answer.message.length > 0 } } satisfies unknown;
}

const FETCH: readonly Walk[] = [
  {
    name: "a remote that moved is read, and the clone's own files and commit are where they were",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const clone = cloneOf(side, area, root);
      const moved = side.world.branch(root, 'main', { 'a.txt': 'two\n', 'b.txt': 'new\n' });
      const fetched = fetchedOf(side, clone);
      return { base, moved, fetched, files: filesIn(clone), head: side.world.head(clone), located: located(side, clone) };
    },
    says: {
      base: 'commit-1',
      fetched: { answer: { state: 'fetched' } },
      files: { 'a.txt': 'one\n' },
      head: 'commit-1',
      located: { answer: { base: true, commit: 'commit-2', ref: 'refs/heads/main', remote: true } },
      moved: 'commit-2',
    },
  },
  {
    name: 'a repository with no remote follows none, and a remote that is gone is said and leaves what was read of it',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const clone = cloneOf(side, area, root);
      const alone = fetchedOf(side, root);
      fs.renameSync(root, `${root}.gone`);
      return { alone, gone: fetchedOf(side, clone), located: located(side, clone) };
    },
    says: {
      alone: { answer: { state: 'no-upstream' } },
      gone: { answer: { said: true, state: 'unfetched' } },
      located: { answer: { base: true, commit: 'commit-1', ref: 'refs/heads/main', remote: true } },
    },
  },
  {
    name: 'REFUSED: a path that is no directory, and a directory that is no repository',
    walk: (side, area) => [fetchedOf(side, path.join(area, 'none')), fetchedOf(side, area)],
    says: [{ refused: true }, { refused: true }],
  },
];

/** The files the walks of `list` and `search` read. */
const SOURCES = {
  'README.md': 'foo (one)\nbar\n',
  'src/a.ts': 'const Foo = 1;\nfoo(Foo);\nfoo();\n',
  'src/deep/b.ts': 'none\n',
  'src/deep/c.ts': 'foo\nfoo again',
  'src.txt': '',
};

/** A repository of `SOURCES` and the commit a walk reads, its files changed since and one added that no commit has. */
function sources(side: Side, area: string) {
  const { root, base } = repoIn(side, area, SOURCES);
  fs.writeFileSync(path.join(root, 'src', 'a.ts'), 'foo untracked\n');
  fs.writeFileSync(path.join(root, 'new.ts'), 'foo\n');
  return { repo: root, commit: base };
}

const LIST: readonly Walk[] = [
  {
    name: "the root and a folder each list their own entries, folders among them, as the commit has them; a window answers its part and the whole's count",
    walk: (side, area) => {
      const at = sources(side, area);
      const of = (folder: string | null, skip = 0, most = 10) =>
        side.place.askNow('list', { ...at, path: folder, match: null, skip, most });
      return { root: of(null), folder: of('src'), second: of(null, 1, 1), past: of(null, 9) };
    },
    says: {
      folder: {
        answer: {
          at: 'directory',
          items: [
            { kind: 'file', path: 'src/a.ts', size: 32 },
            { kind: 'directory', path: 'src/deep', size: null },
          ],
          total: 2,
        },
      },
      past: { answer: { at: 'directory', items: [], total: 3 } },
      root: {
        answer: {
          at: 'directory',
          items: [
            { kind: 'file', path: 'README.md', size: 14 },
            { kind: 'file', path: 'src.txt', size: 0 },
            { kind: 'directory', path: 'src', size: null },
          ],
          total: 3,
        },
      },
      second: { answer: { at: 'directory', items: [{ kind: 'file', path: 'src.txt', size: 0 }], total: 3 } },
    },
  },
  {
    name: 'a pattern lists the files it names in every folder: a star stays in its folder, two cross them, and one no file matches lists none',
    walk: (side, area) => {
      const at = sources(side, area);
      const of = (match: string, skip = 0, most = 10) => side.place.askNow('list', { ...at, path: null, match, skip, most });
      const paths = (match: string) => {
        const { answer } = of(match) as { answer: { items: readonly { path: string }[]; total: number } };
        return [answer.total, ...answer.items.map((item) => item.path)];
      };
      return { two: of('**/*.ts', 1, 1), star: paths('src/*'), across: paths('src/**'), top: paths('*.ts'), one: paths('**/[bc].t?') };
    },
    says: {
      across: [3, 'src/a.ts', 'src/deep/b.ts', 'src/deep/c.ts'],
      one: [2, 'src/deep/b.ts', 'src/deep/c.ts'],
      star: [1, 'src/a.ts'],
      top: [0],
      two: { answer: { at: 'directory', items: [{ kind: 'file', path: 'src/deep/b.ts', size: 5 }], total: 3 } },
    },
  },
  {
    name: 'REFUSED: a path that is absent, one that is a file, a commit the repository lacks and a folder that is no repository are each told apart from an empty folder',
    walk: (side, area) => {
      const at = sources(side, area);
      const of = (folder: string, more: object = {}) =>
        side.place.askNow('list', { ...at, path: folder, match: null, skip: 0, most: 10, ...more });
      return [of('gone'), of('src/a.ts'), of('src', { commit: 'f'.repeat(40) }), of('src', { repo: path.join(area, 'none') })];
    },
    says: [{ answer: { at: 'absent' } }, { answer: { at: 'file' } }, { refused: true }, { refused: true }],
  },
];

const SEARCH: readonly Walk[] = [
  {
    name: 'a line that ends as Windows ends one is answered with no line end',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'crlf.txt': 'foo\r\nbar\r\n' });
      return side.place.askNow('search', {
        repo: root,
        commit: base,
        pattern: 'foo',
        fixed: true,
        ignoreCase: false,
        match: null,
        skip: 0,
        most: 10,
      });
    },
    says: { answer: { items: [{ line: 1, path: 'crlf.txt', text: 'foo' }], total: 1 } },
  },
  {
    name: 'the lines that match are answered by path then line, as the commit has them, and none is an answer; case counts unless it is asked not to',
    walk: (side, area) => {
      const at = sources(side, area);
      const of = (pattern: string, more: object = {}) =>
        side.place.askNow('search', { ...at, pattern, fixed: false, ignoreCase: false, match: null, skip: 0, most: 10, ...more });
      return {
        foo: of('^foo'),
        none: of('untracked'),
        fixed: of('(', { fixed: true, match: 'src/*' }),
        anyCase: of('CONST|BAR', { ignoreCase: true }),
        dash: of('-e'),
      };
    },
    says: {
      anyCase: {
        answer: {
          items: [
            { line: 2, path: 'README.md', text: 'bar' },
            { line: 1, path: 'src/a.ts', text: 'const Foo = 1;' },
          ],
          total: 2,
        },
      },
      dash: { answer: { items: [], total: 0 } },
      fixed: {
        answer: {
          items: [
            { line: 2, path: 'src/a.ts', text: 'foo(Foo);' },
            { line: 3, path: 'src/a.ts', text: 'foo();' },
          ],
          total: 2,
        },
      },
      foo: {
        answer: {
          items: [
            { line: 1, path: 'README.md', text: 'foo (one)' },
            { line: 2, path: 'src/a.ts', text: 'foo(Foo);' },
            { line: 3, path: 'src/a.ts', text: 'foo();' },
            { line: 1, path: 'src/deep/c.ts', text: 'foo' },
            { line: 2, path: 'src/deep/c.ts', text: 'foo again' },
          ],
          total: 5,
        },
      },
      none: { answer: { items: [], total: 0 } },
    },
  },
  {
    name: 'a window that opens within a file and ends within another answers its lines alone, with the count of all; one past the end answers none',
    walk: (side, area) => {
      const at = sources(side, area);
      const of = (skip: number, most: number) =>
        side.place.askNow('search', { ...at, pattern: '^foo', fixed: false, ignoreCase: false, match: '**/*.ts', skip, most });
      return { within: of(1, 2), past: of(4, 2) };
    },
    says: {
      past: { answer: { items: [], total: 4 } },
      within: {
        answer: {
          items: [
            { line: 3, path: 'src/a.ts', text: 'foo();' },
            { line: 1, path: 'src/deep/c.ts', text: 'foo' },
          ],
          total: 4,
        },
      },
    },
  },
  {
    name: 'REFUSED: a pattern that is no expression, and a commit the repository lacks',
    walk: (side, area) => {
      const at = { ...sources(side, area), fixed: false, ignoreCase: false, match: null, skip: 0, most: 10 };
      return [
        side.place.askNow('search', { ...at, pattern: '(' }),
        side.place.askNow('search', { ...at, pattern: 'foo', commit: 'f'.repeat(40) }),
      ];
    },
    says: [{ refused: true }, { refused: true }],
  },
];

const LOG: readonly Walk[] = [
  {
    name: "a commit's history is answered latest first with its messages, a window of it saying whether more are left, and by path those that touched it",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const two = side.world.branch(root, 'main', { 'dir/b.txt': 'two\n' });
      const three = side.world.branch(root, 'main', { 'a.txt': 'three\n' });
      const of = (folder: string | null, skip: number, most: number, commit = three) => {
        const { items, more } = answerOf(side.place.askNow('log', { repo: root, commit, path: folder, skip, most }));
        const dated = items.every((item) => item.author.length > 0 && !Number.isNaN(Date.parse(item.date)));
        return { items: items.map((item) => [item.commit, item.message]), more, dated };
      };
      return {
        base,
        two,
        three,
        whole: of(null, 0, 3),
        first: of(null, 0, 1),
        next: of(null, 1, 1),
        older: of(null, 0, 9, two),
        touched: of('dir', 0, 9),
      };
    },
    says: {
      base: 'commit-1',
      first: { dated: true, items: [['commit-2', 'on main']], more: true },
      next: { dated: true, items: [['commit-3', 'on main']], more: true },
      older: {
        dated: true,
        items: [
          ['commit-3', 'on main'],
          ['commit-1', 'base'],
        ],
        more: false,
      },
      three: 'commit-2',
      touched: { dated: true, items: [['commit-3', 'on main']], more: false },
      two: 'commit-3',
      whole: {
        dated: true,
        items: [
          ['commit-2', 'on main'],
          ['commit-3', 'on main'],
          ['commit-1', 'base'],
        ],
        more: false,
      },
    },
  },
  {
    name: 'REFUSED: a commit the repository lacks, and a path that is no directory',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const of = (repo: string, commit: string) => side.place.askNow('log', { repo, commit, path: null, skip: 0, most: 1 });
      return [of(root, 'f'.repeat(40)), of(path.join(area, 'none'), base)];
    },
    says: [{ refused: true }, { refused: true }],
  },
];

const MAKE: readonly Walk[] = [
  {
    name: "a branch's tip is the commit it is at: a cut's is the commit it was cut from, and a branch the repository lacks has none",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const before = side.world.tip(root, 'wf/r/one');
      const { name } = cut(side, area, root, 'one');
      const work = side.world.branch(root, 'work', { 'b.txt': 'two\n' });
      return {
        base,
        before,
        work,
        main: side.world.tip(root, 'main'),
        cut: side.world.tip(root, name),
        onWork: side.world.tip(root, 'work'),
        none: side.world.tip(root, 'gone'),
        commit: side.world.tip(root, base),
      };
    },
    says: {
      base: 'commit-1',
      before: null,
      commit: null,
      cut: 'commit-1',
      main: 'commit-1',
      none: null,
      onWork: 'commit-2',
      work: 'commit-2',
    },
  },
  {
    name: 'a cut is a directory at `at`, on a new branch at the commit it was cut from, holding its files',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' });
      const { at, made } = cut(side, area, root, 'one', base);
      return { base, made, files: filesIn(at), head: side.world.head(at), standing: stand(side, root) };
    },
    says: {
      base: 'commit-1',
      files: { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' },
      head: 'commit-1',
      made: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      standing: { answer: { branches: [], tips: { main: 'commit-1', 'wf/r/one': 'commit-1' } } },
    },
  },
  {
    name: 'a branch of `also` that changed another file is merged in, in a commit after both',
    walk: (side, area) => {
      const { root, work, main } = forked(side, area);
      const { at, name, made } = cut(side, area, root, 'one', 'main', ['work']);
      return { main, work, made, files: filesIn(at), parents: side.world.read(root, name).parents };
    },
    says: {
      files: { 'a.txt': 'ours\n', 'b.txt': 'two\n' },
      made: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      main: 'commit-1',
      parents: ['commit-1', 'commit-2'],
      work: 'commit-2',
    },
  },
  {
    name: 'a branch of `also` that only follows the cut is taken as it is, with no commit made',
    walk: (side, area) => {
      const { root, base, work } = forked(side, area);
      const { at, made } = cut(side, area, root, 'one', base, ['work']);
      return { work, made, files: filesIn(at), head: side.world.head(at) };
    },
    says: {
      files: { 'a.txt': 'one\n', 'b.txt': 'two\n' },
      head: 'commit-1',
      made: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      work: 'commit-1',
    },
  },
  {
    name: 'a branch of `also` that changed the same path is left in conflict and listed, and the hand-off commits it after both',
    walk: (side, area) => {
      const { root, clash, main } = forked(side, area);
      const { at, name, made } = cut(side, area, root, 'one', 'main', ['clash', 'work']);
      const marked = fs.readFileSync(path.join(at, 'a.txt'), 'utf8');
      const handed = side.place.askNow('handoff', { workspace: at, step: 'one', why: '', run: null });
      return {
        main,
        clash,
        made,
        marked: ['<<<<<<<', 'ours\n', '=======', 'theirs\n', '>>>>>>>'].every((part) => marked.includes(part)),
        handed,
        parents: side.world.read(root, name).parents,
      };
    },
    says: {
      clash: 'commit-1',
      handed: { answer: { commit: 'commit-2' } },
      made: { answer: { branch: 'wf/r/one', conflicts: ['a.txt'], notes: [], workspace: '<area>/ws/one' } },
      main: 'commit-3',
      marked: true,
      parents: ['commit-3', 'commit-1'],
    },
  },
  {
    name: 'asked again it takes up the same workspace, with the work left uncommitted in it kept',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const first = cut(side, area, root, 'one');
      fs.writeFileSync(path.join(first.at, 'left.txt'), 'left by the step\n');
      const again = cut(side, area, root, 'one');
      return { base, first: first.made, again: again.made, files: filesIn(again.at), head: side.world.head(again.at) };
    },
    says: {
      again: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      base: 'commit-1',
      files: { 'a.txt': 'one\n', 'left.txt': 'left by the step\n' },
      first: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      head: 'commit-1',
    },
  },
  {
    name: 'asked once more after its directory was removed, on a branch with no commit of its own, it is cut again',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const first = cut(side, area, root, 'one');
      fs.rmSync(first.at, { recursive: true, force: true });
      const again = cut(side, area, root, 'one');
      return { first: first.made, again: again.made, there: fs.existsSync(first.at) };
    },
    says: {
      again: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      first: { answer: { branch: 'wf/r/one', conflicts: [], notes: [], workspace: '<area>/ws/one' } },
      there: true,
    },
  },
  {
    name: 'a branch of `also` the repository lacks is a note, and the workspace is cut all the same',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at, made } = cut(side, area, root, 'one', 'main', ['nope']);
      const { notes, ...rest } = answerOf(made);
      return { ...rest, notes: notes.length, files: filesIn(at) };
    },
    says: { branch: 'wf/r/one', conflicts: [], files: { 'a.txt': 'one\n' }, notes: 1, workspace: '<area>/ws/one' },
  },
  {
    name: 'REFUSED: an `at` held on another branch, a branch that is there already, a `from` that names nothing, and no directory',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at } = cut(side, area, root, 'one');
      const ask = (request: Partial<PlaceRequests['make']>) =>
        side.place.askNow('make', { repo: root, at, run: 'r', leaf: 'one', from: 'main', also: [], ...request });
      return [
        ask({ leaf: 'two' }),
        ask({ at: path.join(area, 'ws', 'other') }),
        ask({ at: path.join(area, 'ws', 'three'), leaf: 'three', from: 'nope' }),
        ask({ repo: path.join(area, 'none') }),
      ];
    },
    says: [{ refused: true }, { refused: true }, { refused: true }, { refused: true }],
  },
  {
    name: 'asked `again` once its folder is gone, a workspace is made on its branch with the commits it holds; asked as a first cut, it is refused and the branch stays',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at, name } = cut(side, area, root, 'one');
      fs.writeFileSync(path.join(at, 'a.txt'), 'worked\n');
      const tip = side.world.commit(at, 'work');
      const removed = side.place.askNow('remove', { repo: root, workspaces: [at], branches: [] });
      const request = { repo: root, at, run: 'r', leaf: 'one', from: 'main', also: [] };
      const first = side.place.askNow('make', request);
      const unmoved = side.world.tip(root, name) === tip;
      const again = side.place.askNow('make', { ...request, again: true });
      return {
        removed: 'answer' in removed && removed.answer.removed.length,
        first,
        unmoved,
        again: 'answer' in again && again.answer.branch,
        files: filesIn(at),
        kept: side.world.tip(root, name) === tip,
      };
    },
    says: { again: 'wf/r/one', files: { 'a.txt': 'worked\n' }, first: { refused: true }, kept: true, removed: 1, unmoved: true },
  },
  {
    name: 'REFUSED: asked `again` with its branch gone too, saying the source is gone, and nothing is made',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const at = path.join(area, 'ws', 'one');
      const again = side.place.askNow('make', { repo: root, at, run: 'r', leaf: 'one', from: 'main', also: [], again: true });
      return { gone: 'refused' in again && again.sourceGone === true, stands: fs.existsSync(at) };
    },
    says: { gone: true, stands: false },
  },
  {
    name: 'asked with `given`, the folder is copied whole to `to`, kept out of what the workspace holds uncommitted, and written anew when asked again',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const from = path.join(area, 'inputs');
      fs.mkdirSync(path.join(from, 'cards'), { recursive: true });
      fs.writeFileSync(path.join(from, 'DESIGN.md'), 'draft\n');
      fs.writeFileSync(path.join(from, 'cards', 'x.md'), 'card\n');
      const request = { repo: root, at: path.join(area, 'ws', 'one'), run: 'r', leaf: 'one', from: 'main', also: [] };
      const asked = { ...request, given: { from, to: 'given/inputs' } };
      const { notes, ...first } = answerOf(side.place.askNow('make', asked));
      const copied = filesIn(path.join(request.at, 'given', 'inputs'));
      const changes = side.world.changes(request.at);
      fs.rmSync(path.join(from, 'DESIGN.md'));
      const again = answerOf(side.place.askNow('make', asked)).given;
      return { first, notes: notes.length, copied, changes, again, after: filesIn(path.join(request.at, 'given', 'inputs')) };
    },
    says: {
      after: { '.gitignore': '*\n', 'cards/x.md': 'card\n' },
      again: 'given/inputs',
      changes: [],
      copied: { '.gitignore': '*\n', 'DESIGN.md': 'draft\n', 'cards/x.md': 'card\n' },
      first: { branch: 'wf/r/one', conflicts: [], given: 'given/inputs', workspace: '<area>/ws/one' },
      notes: 1,
    },
  },
  {
    name: 'REFUSED: a copy `given` over a file the repository holds under `to`, of a folder with a `.gitignore` at its top, and to a `to` that climbs out or passes a file',
    walk: (side, area) => {
      const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'given/inputs/kept.md': 'kept\n' });
      const from = path.join(area, 'inputs');
      fs.mkdirSync(from);
      fs.writeFileSync(path.join(from, 'DESIGN.md'), 'draft\n');
      const tracked = side.place.askNow('make', {
        repo: root,
        at: path.join(area, 'ws', 'one'),
        run: 'r',
        leaf: 'one',
        from: 'main',
        also: [],
        given: { from, to: 'given/inputs' },
      });
      fs.mkdirSync(path.join(area, 'other'));
      const { root: other } = repoIn(side, path.join(area, 'other'));
      fs.writeFileSync(path.join(from, '.gitignore'), 'handed\n');
      const ignoring = side.place.askNow('make', {
        repo: other,
        at: path.join(area, 'ws', 'two'),
        run: 'r',
        leaf: 'two',
        from: 'main',
        also: [],
        given: { from, to: 'given/inputs' },
      });
      fs.rmSync(path.join(from, '.gitignore'));
      fs.writeFileSync(path.join(area, 'ws', 'x'), 'beside\n');
      const at = path.join(area, 'ws', 'one');
      const outside = ['../x', 'a.txt/inputs'].map((to) =>
        side.place.askNow('make', { repo: root, at, run: 'r', leaf: 'one', from: 'main', also: [], given: { from, to } }),
      );
      return {
        tracked,
        ignoring,
        outside,
        kept: fs.readFileSync(path.join(at, 'given', 'inputs', 'kept.md'), 'utf8'),
        beside: fs.readFileSync(path.join(area, 'ws', 'x'), 'utf8'),
        file: fs.readFileSync(path.join(at, 'a.txt'), 'utf8'),
      };
    },
    says: {
      beside: 'beside\n',
      file: 'one\n',
      ignoring: { refused: true },
      kept: 'kept\n',
      outside: [{ refused: true }, { refused: true }],
      tracked: { refused: true },
    },
  },
];

const HANDOFF: readonly Walk[] = [
  {
    name: 'a workspace holds uncommitted what a step left in it, by path in order, and nothing once it is handed off',
    walk: (side, area) => {
      const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'gone.txt': 'bye\n' });
      const { at } = cut(side, area, root, 'one');
      const clean = side.world.changes(at);
      fs.writeFileSync(path.join(at, 'new.txt'), 'new\n');
      fs.writeFileSync(path.join(at, 'a.txt'), 'changed\n');
      fs.rmSync(path.join(at, 'gone.txt'));
      const left = side.world.changes(at);
      side.place.askNow('handoff', { workspace: at, step: 'one', why: '', run: null });
      return { clean, left, handedOff: side.world.changes(at), checkout: side.world.changes(root) };
    },
    says: { checkout: [], clean: [], handedOff: [], left: ['a.txt', 'gone.txt', 'new.txt'] },
  },
  {
    name: 'a clean workspace hands off nothing',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at } = cut(side, area, root, 'one');
      return side.place.askNow('handoff', { workspace: at, step: 'one', why: '', run: null });
    },
    says: { answer: { commit: null } },
  },
  {
    name: "what a step left — a file added, one changed, one removed — is committed on its branch under the hand-off's message, once",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\n', 'gone.txt': 'bye\n' });
      const { at, name } = cut(side, area, root, 'one');
      fs.writeFileSync(path.join(at, 'a.txt'), 'changed\n');
      fs.mkdirSync(path.join(at, 'dir'));
      fs.writeFileSync(path.join(at, 'dir', 'new.txt'), 'new\n');
      fs.rmSync(path.join(at, 'gone.txt'));
      const request = { workspace: at, step: 'one', why: ', before its run was forgotten', run: 'r-1' };
      const first = side.place.askNow('handoff', request);
      const report = { repo: root, baseRef: base, onto: 'main', branches: [name], diffOf: [], atBase: [] };
      return {
        base,
        first,
        head: side.world.head(at),
        commit: side.world.read(root, name),
        second: side.place.askNow('handoff', request),
        files: answerOf(side.place.askNow('report', report)).files,
      };
    },
    says: {
      base: 'commit-1',
      commit: { message: 'one: hand off what was left uncommitted, before its run was forgotten', parents: ['commit-1'] },
      files: {
        'wf/r/one': [
          { added: 1, path: 'a.txt', removed: 1, status: 'modified' },
          { added: 1, path: 'dir/new.txt', removed: 0, status: 'added' },
          { added: 0, path: 'gone.txt', removed: 1, status: 'removed' },
        ],
      },
      first: { answer: { commit: 'commit-2' } },
      head: 'commit-2',
      second: { answer: { commit: null } },
    },
  },
  {
    name: 'a commit is read by the paths it changed against its first parent: a first commit, a hand-off, and a merge by what it brought',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\n', 'gone.txt': 'bye\n', 'kept.txt': 'kept\n' });
      const { at, name } = cut(side, area, root, 'one');
      fs.writeFileSync(path.join(at, 'a.txt'), 'changed\n');
      fs.mkdirSync(path.join(at, 'dir'));
      fs.writeFileSync(path.join(at, 'dir', 'new.txt'), 'new\n');
      fs.rmSync(path.join(at, 'gone.txt'));
      side.place.askNow('handoff', { workspace: at, step: 'one', why: '', run: null });
      side.world.branch(root, 'main', { 'main.txt': 'on main\n' });
      side.world.stage(root, name);
      const merge = side.world.commit(root, 'merge one');
      return {
        first: side.world.changed(root, base),
        handed: side.world.changed(root, name),
        merge: side.world.changed(root, merge),
        byBranch: side.world.changed(root, 'main'),
      };
    },
    says: {
      first: ['a.txt', 'gone.txt', 'kept.txt'],
      handed: ['a.txt', 'dir/new.txt', 'gone.txt'],
      merge: ['a.txt', 'dir/new.txt', 'gone.txt'],
      byBranch: ['a.txt', 'dir/new.txt', 'gone.txt'],
    },
  },
  {
    name: 'REFUSED: a path that is no directory, and a directory that is no workspace',
    walk: (side, area) => [
      side.place.askNow('handoff', { workspace: path.join(area, 'none'), step: 'one', why: '', run: null }),
      side.place.askNow('handoff', { workspace: area, step: 'one', why: '', run: null }),
    ],
    says: [{ refused: true }, { refused: true }],
  },
];

/** `read` of `request` as both sides say it: each file's bytes as the text they are. */
function readOf({ place }: Side, request: PlaceRequests['read']) {
  const { at } = answerOf(place.askNow('read', request));
  const said = (one: PathAt) => ('bytes' in one ? { ...one, bytes: one.bytes && Buffer.from(one.bytes).toString('utf8') } : one);
  return Object.fromEntries(
    Object.entries(at).map(([rev, paths]) => [
      rev,
      paths && Object.fromEntries(Object.entries(paths).map(([file, one]) => [file, said(one)])),
    ]),
  ) satisfies unknown;
}

/** A repository whose branch `work` changed `a.txt`, kept `same.txt` and added `new.txt`, a copy of `same.txt`, and `dir` in both. */
function twoCommits(side: Side, area: string) {
  const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'same.txt': 'é\n', 'dir/in.txt': 'x\n' });
  side.world.branch(root, 'work', { 'a.txt': 'one and two\n', 'new.txt': 'é\n' });
  return { repo: root, at: ['main', 'work'], paths: ['a.txt', 'same.txt', 'new.txt', 'dir', 'nope/x.txt'] };
}

const READ: readonly Walk[] = [
  {
    name: 'what two commits hold at each path: one id for the same bytes at any path or commit, another for others, a directory, nothing',
    walk: (side, area) => readOf(side, { ...twoCommits(side, area), most: null }),
    says: {
      main: {
        'a.txt': { bytes: null, id: 'commit-1', kind: 'file', size: 4 },
        dir: { kind: 'directory' },
        'new.txt': { kind: 'absent' },
        'nope/x.txt': { kind: 'absent' },
        'same.txt': { bytes: null, id: 'commit-2', kind: 'file', size: 3 },
      },
      work: {
        'a.txt': { bytes: null, id: 'commit-3', kind: 'file', size: 12 },
        dir: { kind: 'directory' },
        'new.txt': { bytes: null, id: 'commit-2', kind: 'file', size: 3 },
        'nope/x.txt': { kind: 'absent' },
        'same.txt': { bytes: null, id: 'commit-2', kind: 'file', size: 3 },
      },
    },
  },
  {
    name: 'the bytes of each file no larger than the most asked, and those of a larger one alone left out',
    walk: (side, area) => {
      const read = readOf(side, { ...twoCommits(side, area), paths: ['a.txt', 'same.txt'], most: 4 });
      return Object.entries(read).map(([rev, paths]) => [rev, Object.values(paths ?? {}).map((one) => 'bytes' in one && one.bytes)]);
    },
    says: [
      ['main', ['one\n', 'é\n']],
      ['work', [null, 'é\n']],
    ],
  },
  {
    name: 'a commit the repository does not have is null, beside one it reads; no path asked is no path answered',
    walk: (side, area) => {
      const { repo } = twoCommits(side, area);
      const at = ['f'.repeat(40), 'main'];
      return [readOf(side, { repo, at, paths: ['dir'], most: 9 }), readOf(side, { repo, at, paths: [], most: 9 })];
    },
    says: [
      { 'commit-1': null, main: { dir: { kind: 'directory' } } },
      { 'commit-1': null, main: {} },
    ],
  },
  {
    name: 'REFUSED: a path that is no directory',
    walk: ({ place }, area) => place.askNow('read', { repo: path.join(area, 'none'), at: ['main'], paths: ['a.txt'], most: null }),
    says: { refused: true },
  },
];

const REPORT: readonly Walk[] = [
  {
    name: "a branch's files changed, added and removed, with their counts, the diff's lines and the base's text",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\ntwo\nthree\n', 'gone.txt': 'bye\n', 'dir/in.txt': 'x\n' });
      side.world.branch(root, 'work', { 'a.txt': 'one\n2\nthree\nfour\n', 'new.txt': 'n1\nn2\n', 'gone.txt': null });
      const { diffs, ...rest } = answerOf(
        side.place.askNow('report', {
          repo: root,
          baseRef: base,
          onto: 'main',
          branches: ['work', 'nope'],
          diffOf: ['a.txt', 'new.txt', 'gone.txt', 'dir/in.txt'],
          atBase: ['a.txt', 'new.txt'],
        }),
      );
      const lines = Object.fromEntries(Object.entries(diffs.work).map(([file, diff]) => [file, changedLines(diff)]));
      return { ...rest, diffs: { ...diffs, work: lines } };
    },
    says: {
      at: { baseRef: 'commit-1', from: { work: 'commit-1' }, onto: 'commit-1', tips: { work: 'commit-2' } },
      atBase: { 'a.txt': 'one\ntwo\nthree\n', 'new.txt': null },
      diffs: { work: { 'a.txt': ['-two', '+2', '+four'], 'gone.txt': ['-bye'], 'new.txt': ['+n1', '+n2'] } },
      files: {
        work: [
          { added: 2, path: 'a.txt', removed: 1, status: 'modified' },
          { added: 0, path: 'gone.txt', removed: 1, status: 'removed' },
          { added: 2, path: 'new.txt', removed: 0, status: 'added' },
        ],
      },
    },
  },
  {
    name: 'a branch is read against the commit it shares with the base, so what the base gained since is none of its changes',
    walk: (side, area) => {
      const { root } = forked(side, area);
      const request = { repo: root, baseRef: 'main', onto: 'nope', branches: ['work', 'main'], diffOf: [], atBase: ['b.txt'] };
      return side.place.askNow('report', request);
    },
    says: {
      answer: {
        at: { baseRef: 'main', from: { main: 'commit-1', work: 'commit-2' }, onto: null, tips: { main: 'commit-1', work: 'commit-3' } },
        atBase: { 'b.txt': null },
        diffs: { main: {}, work: {} },
        files: { main: [], work: [{ added: 1, path: 'b.txt', removed: 0, status: 'added' }] },
      },
    },
  },
  {
    name: 'a merged branch is read from the commit it shared with the base as it was merged, so nothing the base gained before or since is a change of its own',
    walk: (side, area) => {
      const { root, base, main } = forked(side, area);
      const { name } = cut(side, area, root, 'one', 'work', ['main']);
      side.world.stage(root, name);
      side.world.commit(root, 'merge one');
      side.world.branch(root, 'main', { 'c.txt': 'since\n' });
      const request = { repo: root, baseRef: base, onto: 'main', branches: [name], diffOf: ['a.txt', 'b.txt'], atBase: [] };
      const { at, files, diffs } = answerOf(side.place.askNow('report', request));
      return { base, main, from: at.from, files, diffed: Object.keys(diffs[name]) };
    },
    says: {
      base: 'commit-1',
      diffed: ['b.txt'],
      files: { 'wf/r/one': [{ added: 1, path: 'b.txt', removed: 0, status: 'added' }] },
      from: { 'wf/r/one': 'commit-2' },
      main: 'commit-2',
    },
  },
  {
    name: "a branch not merged, and one still at the run's base, are read from that base, and the second changed nothing",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const { name } = cut(side, area, root, 'still');
      const work = side.world.branch(root, 'work', { 'b.txt': 'two\n' });
      side.world.branch(root, 'main', { 'a.txt': 'ours\n' });
      const request = { repo: root, baseRef: base, onto: 'main', branches: [name, 'work'], diffOf: [], atBase: [] };
      const { at, files } = answerOf(side.place.askNow('report', request));
      return { base, work, from: at.from, files };
    },
    says: {
      base: 'commit-1',
      files: { 'wf/r/still': [], work: [{ added: 1, path: 'b.txt', removed: 0, status: 'added' }] },
      from: { 'wf/r/still': 'commit-1', work: 'commit-1' },
      work: 'commit-2',
    },
  },
  {
    name: "a later base merged into a branch, the run's base not moved, is none of its changes, nor is what the base gained since",
    walk: (side, area) => {
      const { root, base, main } = forked(side, area);
      const { name } = cut(side, area, root, 'one', 'work', ['main']);
      side.world.branch(root, 'main', { 'c.txt': 'since\n' });
      const request = { repo: root, baseRef: base, onto: 'main', branches: [name], diffOf: ['a.txt', 'b.txt'], atBase: [] };
      const { at, files, diffs } = answerOf(side.place.askNow('report', request));
      return { base, main, from: at.from, files, diffed: Object.keys(diffs[name]) };
    },
    says: {
      base: 'commit-1',
      diffed: ['b.txt'],
      files: { 'wf/r/one': [{ added: 1, path: 'b.txt', removed: 0, status: 'added' }] },
      from: { 'wf/r/one': 'commit-2' },
      main: 'commit-2',
    },
  },
  {
    name: "a branch cut from a base its base branch does not hold is read from that base: the run's own is the later one",
    walk: (side, area) => {
      const { root, base, main } = forked(side, area);
      side.world.branch(root, 'later', { 'c.txt': 'own\n' }, 'main');
      side.world.putBack(root, base);
      const request = { repo: root, baseRef: main, onto: 'main', branches: ['later'], diffOf: [], atBase: [] };
      const { at, files } = answerOf(side.place.askNow('report', request));
      return { main, from: at.from, files };
    },
    says: {
      files: { later: [{ added: 1, path: 'c.txt', removed: 0, status: 'added' }] },
      from: { later: 'commit-1' },
      main: 'commit-1',
    },
  },
  {
    name: "a base merged from the remote, ahead of the clone's own, is none of a branch's changes, before the remote merges the branch and after",
    walk: (side, area) => {
      const { root, base, main } = forked(side, area);
      const { name } = cut(side, area, root, 'one', 'work', ['main']);
      const tip = side.world.tip(root, name) ?? '';
      const clone = cloneOf(side, area, root);
      side.world.putBack(clone, base);
      const read = () => {
        const request = { repo: clone, baseRef: base, onto: 'main', branches: [tip], diffOf: [], atBase: [] };
        const { at, files } = answerOf(side.place.askNow('report', request));
        return { from: at.from[tip], files: files[tip].map((file) => file.path) };
      };
      const before = read();
      side.world.stage(root, name);
      side.world.commit(root, 'merge one');
      fetchedOf(side, clone);
      return { main, before, after: read() };
    },
    says: {
      after: { files: ['b.txt'], from: 'commit-1' },
      before: { files: ['b.txt'], from: 'commit-1' },
      main: 'commit-1',
    },
  },
  {
    name: 'REFUSED: a base the repository cannot read, and a path that is no directory',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const ask = (repo: string, baseRef: string) =>
        side.place.askNow('report', { repo, baseRef, onto: 'main', branches: [], diffOf: [], atBase: [] });
      return [ask(root, 'nope'), ask(path.join(area, 'none'), 'main')];
    },
    says: [{ refused: true }, { refused: true }],
  },
];

const CHANGED: readonly Walk[] = [
  {
    name: 'a branch changed one file, removed one, added one and moved one: each path once with its content, a move as two, by path',
    walk: (side, area) => {
      const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'gone.txt': 'g\n', 'old name.txt': 'moved\n', 'same.txt': 's\n' });
      side.world.branch(root, 'work', {
        'a.txt': 'two\n',
        'gone.txt': null,
        'old name.txt': null,
        'new/é name.txt': 'moved\n',
        'z.txt': 'z\n',
      });
      return side.place.askNow('changed', { repo: root, onto: 'main', branch: 'work' });
    },
    says: {
      answer: {
        base: 'commit-1',
        files: [
          { change: 'modified', content: '100644:commit-2', path: 'a.txt' },
          { change: 'removed', content: null, path: 'gone.txt' },
          { change: 'added', content: '100644:commit-3', path: 'new/é name.txt' },
          { change: 'removed', content: null, path: 'old name.txt' },
          { change: 'added', content: '100644:commit-4', path: 'z.txt' },
        ],
        tip: 'commit-5',
      },
    },
  },
  {
    name: 'a file the base brought in by a merge is no change of the branch, and a branch at its base changed nothing',
    walk: (side, area) => {
      const { root, work } = forked(side, area);
      const merged = cut(side, area, root, 'merged', 'work', ['main']);
      const ask = (branch: string) => {
        const { files } = answerOf(side.place.askNow('changed', { repo: root, onto: 'main', branch }));
        return files.map(({ path, change }) => `${change} ${path}`);
      };
      return { work: work !== '', merged: ask(merged.name), base: ask('main') };
    },
    says: { base: [], merged: ['added b.txt'], work: true },
  },
  {
    name: 'a branch or a base the repository lacks, and a folder that is no directory, are refused',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      return [
        side.place.askNow('changed', { repo: root, onto: 'main', branch: 'nowhere' }),
        side.place.askNow('changed', { repo: root, onto: 'nowhere', branch: 'main' }),
        side.place.askNow('changed', { repo: path.join(area, 'none'), onto: 'main', branch: 'main' }),
      ];
    },
    says: [{ refused: true }, { refused: true }, { refused: true }],
  },
];

const STANDING: readonly Walk[] = [
  {
    name: 'every branch and its commit; a branch at its base is on it, with no work past it',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const { name } = cut(side, area, root, 'one');
      return { base, none: stand(side, root), one: stand(side, root, [{ branch: name, baseRef: base }]) };
    },
    says: {
      base: 'commit-1',
      none: { answer: { branches: [], tips: { main: 'commit-1', 'wf/r/one': 'commit-1' } } },
      one: {
        answer: {
          branches: [{ ahead: 0, branch: 'wf/r/one', onBase: 'yes', pastBase: false, tip: 'commit-1' }],
          tips: { main: 'commit-1', 'wf/r/one': 'commit-1' },
        },
      },
    },
  },
  {
    name: 'a branch one commit ahead is not on its base; once landed it is, with work past the commit its run started from',
    walk: (side, area) => {
      const { root, base, work } = forked(side, area);
      const asked = [{ branch: 'work', baseRef: base }];
      const ahead = stand(side, root, asked);
      side.world.stage(root, 'work');
      side.world.commit(root, 'land work');
      return { base, work, ahead, landed: stand(side, root, asked) };
    },
    says: {
      ahead: {
        answer: {
          branches: [{ ahead: 1, branch: 'work', onBase: 'no', pastBase: null, tip: 'commit-1' }],
          tips: { clash: 'commit-2', main: 'commit-3', work: 'commit-1' },
        },
      },
      base: 'commit-4',
      landed: {
        answer: {
          branches: [{ ahead: 0, branch: 'work', onBase: 'yes', pastBase: true, tip: 'commit-1' }],
          tips: { clash: 'commit-2', main: 'commit-5', work: 'commit-1' },
        },
      },
      work: 'commit-1',
    },
  },
  {
    name: 'a base put back on the commit before a landing no longer holds the result: the branch is ahead again, the checkout as it was',
    walk: (side, area) => {
      const { root, base, main, work } = forked(side, area);
      const asked = [{ branch: 'work', baseRef: base }];
      side.world.stage(root, 'work');
      side.world.commit(root, 'land work');
      fs.writeFileSync(path.join(root, 'a.txt'), 'an edit left uncommitted\n');
      fs.writeFileSync(path.join(root, 'kept.txt'), 'a file no commit knows\n');
      const landed = stand(side, root, asked);
      side.world.putBack(root, main);
      const read = () => ({
        standing: stand(side, root, asked),
        head: side.world.head(root),
        tip: side.world.tip(root, 'main'),
        files: filesIn(root),
        changes: side.world.changes(root),
        staged: side.world.staged(root),
      });
      const putBack = read();
      side.world.stage(root, 'clash');
      side.world.putBack(root, main);
      return { main, work, landed, putBack, overStaged: read() };
    },
    says: {
      landed: {
        answer: {
          branches: [{ ahead: 0, branch: 'work', onBase: 'yes', pastBase: true, tip: 'commit-1' }],
          tips: { clash: 'commit-2', main: 'commit-3', work: 'commit-1' },
        },
      },
      main: 'commit-4',
      overStaged: {
        changes: ['kept.txt'],
        files: { 'a.txt': 'ours\n', 'kept.txt': 'a file no commit knows\n' },
        head: 'commit-4',
        staged: null,
        standing: {
          answer: {
            branches: [{ ahead: 1, branch: 'work', onBase: 'no', pastBase: null, tip: 'commit-1' }],
            tips: { clash: 'commit-2', main: 'commit-4', work: 'commit-1' },
          },
        },
        tip: 'commit-4',
      },
      putBack: {
        changes: ['kept.txt'],
        files: { 'a.txt': 'ours\n', 'kept.txt': 'a file no commit knows\n' },
        head: 'commit-4',
        staged: null,
        standing: {
          answer: {
            branches: [{ ahead: 1, branch: 'work', onBase: 'no', pastBase: null, tip: 'commit-1' }],
            tips: { clash: 'commit-2', main: 'commit-4', work: 'commit-1' },
          },
        },
        tip: 'commit-4',
      },
      work: 'commit-1',
    },
  },
  {
    name: 'a branch the repository no longer has is asked of by the tip its run recorded, and is unknown with none',
    walk: (side, area) => {
      const { root, base, work } = forked(side, area);
      const answer = answerOf(
        stand(side, root, [
          { branch: 'gone', tip: base, baseRef: base },
          { branch: 'gone-ahead', tip: work, baseRef: base },
          { branch: 'gone-untold', baseRef: base },
          { branch: 'gone-unreadable', tip: 'f'.repeat(40), baseRef: base },
          { branch: 'work', baseRef: 'nope' },
        ]),
      );
      return answer.branches;
    },
    says: [
      { ahead: null, branch: 'gone', onBase: 'yes', pastBase: false, tip: null },
      { ahead: null, branch: 'gone-ahead', onBase: 'no', pastBase: null, tip: null },
      { ahead: null, branch: 'gone-untold', onBase: 'unknown', pastBase: null, tip: null },
      { ahead: null, branch: 'gone-unreadable', onBase: 'unknown', pastBase: null, tip: null },
      { ahead: 1, branch: 'work', onBase: 'no', pastBase: null, tip: 'commit-1' },
    ],
  },
  {
    name: 'what was known of a branch is believed while its commit is the one judged, and asked again once it is another',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const { name } = cut(side, area, root, 'one');
      const answer = answerOf(
        stand(side, root, [
          { branch: name, baseRef: base, known: { tip: base, pastBase: true } },
          { branch: name, baseRef: base, known: { tip: 'f'.repeat(40), pastBase: true } },
          { branch: name, baseRef: base, known: { tip: base, pastBase: null } },
        ]),
      );
      return answer.branches;
    },
    says: [
      { ahead: 0, branch: 'wf/r/one', onBase: 'yes', pastBase: true, tip: 'commit-1' },
      { ahead: 0, branch: 'wf/r/one', onBase: 'yes', pastBase: false, tip: 'commit-1' },
      { ahead: 0, branch: 'wf/r/one', onBase: 'yes', pastBase: false, tip: 'commit-1' },
    ],
  },
  {
    name: 'REFUSED: a directory that is no repository, a path that is none, and a base that names nothing',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const ask = (repo: string, onto: string) =>
        side.place.askNow('standing', { repo, base: onto, branches: [{ branch: 'main', baseRef: base }] });
      return [ask(area, 'main'), ask(path.join(area, 'none'), 'main'), ask(root, 'nope')];
    },
    says: [{ refused: true }, { refused: true }, { refused: true }],
  },
];

const TRIAL: readonly Walk[] = [
  {
    name: 'a branch on another file tries clean, one on the same path conflicts with the path named, and one that is lacking is unknown',
    walk: (side, area) => {
      const { root, main } = forked(side, area);
      const trials = [
        { onto: 'main', branch: 'work' },
        { onto: 'main', branch: 'clash' },
        { onto: 'main', branch: 'nope' },
        { onto: 'nope', branch: 'work' },
        { onto: 'work', branch: 'main' },
      ];
      return { main, tried: triedOf(side.place.askNow('trial', { repo: root, trials })), head: side.world.head(root) };
    },
    says: {
      head: 'commit-1',
      main: 'commit-1',
      tried: {
        at: { main: 'commit-1', nope: null, work: 'commit-2' },
        trials: [{ clean: true }, { clean: false, conflicts: ['a.txt'] }, { unknown: true }, { unknown: true }, { clean: true }],
      },
    },
  },
  {
    name: 'REFUSED: a path that is no directory',
    walk: (side, area) => side.place.askNow('trial', { repo: path.join(area, 'none'), trials: [{ onto: 'main', branch: 'work' }] }),
    says: { refused: true },
  },
];

/** A repository with two workspaces: `one` as it was cut, and `two` with a commit of its own, a tracked file changed and one added. */
function twoWorkspaces(side: Side, area: string) {
  const { root, base } = repoIn(side, area);
  const one = cut(side, area, root, 'one');
  const two = cut(side, area, root, 'two');
  fs.writeFileSync(path.join(two.at, 'b.txt'), 'two\n');
  const committed = side.world.commit(two.at, 'add b');
  fs.writeFileSync(path.join(two.at, 'a.txt'), 'changed\n');
  fs.writeFileSync(path.join(two.at, 'left.txt'), 'left\n');
  return { root, base, one, two, committed };
}

/** `inventory` of `root` under `under`, its workspaces by path. */
function listed(side: Side, root: string, under: string) {
  const outcome = side.place.askNow('inventory', { repo: root, under, run: 'r', base: 'main' });
  if (!('answer' in outcome)) return outcome satisfies unknown;
  return { ...outcome.answer, workspaces: [...outcome.answer.workspaces].sort((a, b) => (a.path < b.path ? -1 : 1)) } satisfies unknown;
}

const INVENTORY: readonly Walk[] = [
  {
    name: "the workspaces inside `under`, each clean or with the paths it holds uncommitted, and the run's branches, merged or not",
    walk: (side, area) => {
      const { root, base, committed } = twoWorkspaces(side, area);
      side.world.branch(root, 'other', { 'c.txt': 'three\n' });
      return { base, committed, inside: listed(side, root, path.join(area, 'ws')), elsewhere: listed(side, root, path.join(area, 'else')) };
    },
    says: {
      base: 'commit-1',
      committed: 'commit-2',
      elsewhere: {
        branches: [
          { branch: 'wf/r/one', merged: true },
          { branch: 'wf/r/two', merged: false },
        ],
        workspaces: [],
      },
      inside: {
        branches: [
          { branch: 'wf/r/one', merged: true },
          { branch: 'wf/r/two', merged: false },
        ],
        workspaces: [
          { branch: 'wf/r/one', clean: true, onBranch: true, path: '<area>/ws/one', removable: 'yes', tip: 'commit-1' },
          {
            branch: 'wf/r/two',
            changes: ['a.txt', 'left.txt'],
            clean: false,
            onBranch: true,
            path: '<area>/ws/two',

            removable: 'yes',
            tip: 'commit-2',
          },
        ],
      },
    },
  },
  {
    name: 'a new file in a folder the commit knows is its path, and a folder the commit does not know is named once, whatever it holds',
    walk: (side, area) => {
      const { root } = repoIn(side, area, { 'a.txt': 'one\n', 'kept/a.txt': 'one\n' });
      const { at } = cut(side, area, root, 'one');
      fs.writeFileSync(path.join(at, 'kept', 'new.txt'), 'new\n');
      fs.mkdirSync(path.join(at, 'fresh', 'deep'), { recursive: true });
      fs.writeFileSync(path.join(at, 'fresh', 'deep', 'new.txt'), 'new\n');
      fs.writeFileSync(path.join(at, 'fresh', 'other.txt'), 'new\n');
      const outcome = side.place.askNow('inventory', { repo: root, under: path.join(area, 'ws'), run: 'r', base: 'main' });
      return answerOf(outcome).workspaces.map((w) => w.changes);
    },
    says: [['fresh/', 'kept/new.txt']],
  },
  {
    name: "a run's inventory lists the branches its place named for it, `wf/<run>/<leaf>`, and never another run's",
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const at = (leaf: string) => path.join(area, 'ws', leaf);
      for (const [run, leaf] of [
        ['ra', 'one'],
        ['rb', 'two'],
        ['ra-x', 'three'],
      ])
        side.place.askNow('make', { repo: root, at: at(leaf), run, leaf, from: 'main', also: [] });
      const branchesOf = (run: string) =>
        answerOf(side.place.askNow('inventory', { repo: root, under: path.join(area, 'else'), run, base: 'main' })).branches;
      return { a: branchesOf('ra'), b: branchesOf('rb'), none: branchesOf('rc') };
    },
    says: { a: [{ branch: 'wf/ra/one', merged: true }], b: [{ branch: 'wf/rb/two', merged: true }], none: [] },
  },
  {
    name: 'a workspace whose folder is gone is listed `gone`, its status unread; one there is removable, on its branch',
    walk: (side, area) => {
      const { root, one } = twoWorkspaces(side, area);
      fs.rmSync(one.at, { recursive: true });
      const { workspaces } = answerOf(side.place.askNow('inventory', { repo: root, under: path.join(area, 'ws'), run: 'r', base: 'main' }));
      return [...workspaces].sort((a, b) => (a.path < b.path ? -1 : 1)).map(({ changes: _changes, ...held }) => held);
    },
    says: [
      { branch: 'wf/r/one', clean: null, onBranch: true, path: '<area>/ws/one', removable: 'gone', tip: 'commit-1' },
      { branch: 'wf/r/two', clean: false, onBranch: true, path: '<area>/ws/two', removable: 'yes', tip: 'commit-2' },
    ],
  },
  {
    name: 'a repository that is no directory left nothing: it answers empty',
    walk: (side, area) => listed(side, path.join(area, 'none'), area),
    says: { branches: [], workspaces: [] },
  },
  {
    name: 'a directory that is no repository is no answer: unread, never an empty inventory',
    walk: (side, area) => listed(side, area, area),
    says: { unread: 'inventory' },
  },
];

/** `remove` asked of `root`, what was left and kept said without the place's words. */
function removed(side: Side, root: string, workspaces: readonly string[], branches: readonly string[]) {
  const outcome = side.place.askNow('remove', { repo: root, workspaces, branches });
  if (!('answer' in outcome)) return outcome satisfies unknown;
  const { left, kept, ...rest } = outcome.answer;
  return { ...rest, left: left.map((l) => l.path), kept: kept.map((k) => k.branch) } satisfies unknown;
}

const REMOVE: readonly Walk[] = [
  {
    name: 'a clean workspace goes with its directory and its branch; one that holds work is left, its branch kept, as is one not there',
    walk: (side, area) => {
      const { root, one, two } = twoWorkspaces(side, area);
      const answer = removed(side, root, [one.at, two.at, path.join(area, 'ws', 'never')], [one.name, two.name, 'nope']);
      return {
        answer,
        there: [one.at, two.at].map((at) => fs.existsSync(at)),
        standing: stand(side, root),
        left: listed(side, root, area),
      };
    },
    says: {
      answer: { deleted: ['wf/r/one'], kept: ['wf/r/two', 'nope'], left: ['<area>/ws/two', '<area>/ws/never'], removed: ['<area>/ws/one'] },
      left: {
        branches: [{ branch: 'wf/r/two', merged: false }],
        workspaces: [
          { branch: 'main', clean: true, onBranch: true, path: '<area>/repo', removable: 'yes', tip: 'commit-1' },
          {
            branch: 'wf/r/two',
            changes: ['a.txt', 'left.txt'],
            clean: false,
            onBranch: true,
            path: '<area>/ws/two',

            removable: 'yes',
            tip: 'commit-2',
          },
        ],
      },
      standing: { answer: { branches: [], tips: { main: 'commit-1', 'wf/r/two': 'commit-2' } } },
      there: [false, true],
    },
  },
  {
    name: 'a workspace whose directory is gone is forgotten, and its branch can then be deleted',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at, name } = cut(side, area, root, 'one');
      const held = removed(side, root, [], [name]);
      fs.rmSync(at, { recursive: true });
      return { held, gone: removed(side, root, [], [name]), left: listed(side, root, path.join(area, 'ws')) };
    },
    says: {
      gone: { deleted: ['wf/r/one'], kept: [], left: [], removed: [] },
      held: { deleted: [], kept: ['wf/r/one'], left: [], removed: [] },
      left: { branches: [], workspaces: [] },
    },
  },
  {
    name: 'REFUSED: a path that is no directory',
    walk: (side, area) => removed(side, path.join(area, 'none'), [], []),
    says: { refused: true },
  },
];

const EXPORT: readonly Walk[] = [
  {
    name: "a tag's files are written into a folder not there yet, as the tag has them, with its commit",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' });
      side.world.tag(root, 'v1', base);
      side.world.branch(root, 'main', { 'a.txt': 'later\n', 'c.txt': 'three\n' });
      const into = path.join(area, 'out');
      return { base, exported: side.place.askNow('export', { repo: root, tag: 'v1', into }), files: filesIn(into) };
    },
    says: { base: 'commit-1', exported: { answer: { commit: 'commit-1' } }, files: { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' } },
  },
  {
    name: 'REFUSED: a tag the repository lacks, a folder that holds something, and a path that is no directory',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      side.world.tag(root, 'v1', base);
      const ask = (repo: string, tag: string, into: string) => side.place.askNow('export', { repo, tag, into });
      return [ask(root, 'v2', path.join(area, 'out')), ask(root, 'v1', root), ask(path.join(area, 'none'), 'v1', path.join(area, 'out'))];
    },
    says: [{ refused: true }, { refused: true }, { refused: true }],
  },
];

const SEAL: readonly Walk[] = [
  {
    name: 'an exported tree is sealed once, its files as they were, and a folder no export wrote has nothing to take away',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      side.world.tag(root, 'v1', base);
      const into = path.join(area, 'out');
      side.place.askNow('export', { repo: root, tag: 'v1', into });
      const first = side.place.askNow('seal', { tree: into });
      fs.mkdirSync(path.join(area, 'plain'));
      const plain = side.place.askNow('seal', { tree: path.join(area, 'plain') });
      return { first, again: side.place.askNow('seal', { tree: into }), plain, files: filesIn(into), own: fs.readdirSync(into).sort() };
    },
    says: {
      again: { answer: { removed: false } },
      files: { 'a.txt': 'one\n' },
      first: { answer: { removed: true } },
      own: ['a.txt'],
      plain: { answer: { removed: false } },
    },
  },
  {
    name: 'REFUSED: a path that is no directory, and a repository that holds a commit, which is left as it is',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const outcomes = [side.place.askNow('seal', { tree: path.join(area, 'none') }), side.place.askNow('seal', { tree: root })];
      return { base, outcomes, opened: opened(side, root) };
    },
    says: {
      base: 'commit-1',
      opened: { baseRef: 'commit-1', branch: 'main', repo: '<area>/repo' },
      outcomes: [{ refused: true }, { refused: true }],
    },
  },
];

const CLONE: readonly Walk[] = [
  {
    name: "a repository's URL is cloned into a folder not there yet, which opens on the origin's commit, and asked again is found, not made",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      const into = path.join(area, 'clones', 'here', 'repo');
      const url = `file://${root}`;
      const first = side.place.askNow('clone', { url, into });
      const opening = opened(side, into);
      const files = filesIn(into);
      const again = side.place.askNow('clone', { url, into });
      return { base, first, opened: opening, files, again, beside: fs.readdirSync(path.dirname(into)) };
    },
    says: {
      again: { answer: { made: false, repo: '<area>/clones/here/repo' } },
      base: 'commit-1',
      beside: ['repo'],
      files: { 'a.txt': 'one\n' },
      first: { answer: { made: true, repo: '<area>/clones/here/repo' } },
      opened: { baseRef: 'commit-1', branch: 'main', repo: '<area>/clones/here/repo' },
    },
  },
  {
    name: 'REFUSED: a URL that names no repository, a folder that holds a file but no repository, and a file, each left as it was',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const held = path.join(area, 'held');
      fs.mkdirSync(held);
      fs.writeFileSync(path.join(held, 'note.txt'), 'kept\n');
      fs.writeFileSync(path.join(area, 'file'), 'plain\n');
      const ask = (url: string, into: string) => side.place.askNow('clone', { url, into });
      const outcomes = [
        ask(`file://${path.join(area, 'none')}`, path.join(area, 'out')),
        ask(`file://${root}`, held),
        ask(`file://${root}`, path.join(area, 'file')),
      ];
      return {
        outcomes,
        held: filesIn(held),
        file: fs.readFileSync(path.join(area, 'file'), 'utf8'),
        left: fs.readdirSync(area).sort(),
        heldLeft: fs.readdirSync(held),
      };
    },
    says: {
      file: 'plain\n',
      held: { 'note.txt': 'kept\n' },
      heldLeft: ['note.txt'],
      left: ['file', 'held', 'repo'],
      outcomes: [{ refused: true }, { refused: true }, { refused: true }],
    },
  },
];

const INIT: readonly Walk[] = [
  {
    name: 'a folder not there yet is made a repository with one empty first commit, and asked again is found, not made',
    walk: (side, area) => {
      const dir = path.join(area, 'new', 'work');
      const first = side.place.askNow('init', { dir });
      const head = side.world.head(dir);
      const rooted = side.place.askNow('root', { dir });
      const again = side.place.askNow('init', { dir });
      return { first, head, read: side.world.read(dir, head), rooted, again, headAgain: side.world.head(dir) };
    },
    says: {
      again: { answer: { made: false, repo: '<area>/new/work' } },
      first: { answer: { made: true, repo: '<area>/new/work' } },
      head: 'commit-1',
      headAgain: 'commit-1',
      read: { message: 'Begin', parents: [] },
      rooted: { answer: { root: '<area>/new/work' } },
    },
  },
  {
    name: 'a folder holding files is made a repository whose first commit holds none of them, each left as it was and not committed',
    walk: (side, area) => {
      const dir = path.join(area, 'held');
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'note.txt'), 'kept\n');
      const first = side.place.askNow('init', { dir });
      return { first, files: filesIn(dir), changes: side.world.changes(dir), changed: side.world.changed(dir, side.world.head(dir)) };
    },
    says: {
      changed: [],
      changes: ['note.txt'],
      files: { 'note.txt': 'kept\n' },
      first: { answer: { made: true, repo: '<area>/held' } },
    },
  },
  {
    name: 'a repository with a commit already is found, not made, and given no commit',
    walk: (side, area) => {
      const { root, base } = repoIn(side, area);
      return { base, answer: side.place.askNow('init', { dir: root }), head: side.world.head(root) };
    },
    says: { answer: { answer: { made: false, repo: '<area>/repo' } }, base: 'commit-1', head: 'commit-1' },
  },
  {
    name: 'REFUSED: a relative folder and a file, each left as it was',
    walk: (side, area) => {
      fs.writeFileSync(path.join(area, 'file'), 'plain\n');
      const outcomes = [side.place.askNow('init', { dir: 'relative/work' }), side.place.askNow('init', { dir: path.join(area, 'file') })];
      return { outcomes, left: fs.readdirSync(area).sort(), file: fs.readFileSync(path.join(area, 'file'), 'utf8') };
    },
    says: { file: 'plain\n', left: ['file'], outcomes: [{ refused: true }, { refused: true }] },
  },
];

const SNAPSHOT: readonly Walk[] = [
  {
    name: "a repository's tree is written into a folder not there yet, at its default branch's commit, or at a tag when one is named, with no history",
    walk: (side, area) => {
      const { root, base } = repoIn(side, area, { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' });
      side.world.tag(root, 'v1', base);
      side.world.branch(root, 'main', { 'a.txt': 'later\n', 'dir/in.txt': 'x\n' });
      const head = path.join(area, 'head');
      const tagged = path.join(area, 'tagged');
      return {
        base,
        head: side.place.askNow('snapshot', { url: root, ref: null, into: head }),
        headFiles: filesIn(head),
        tagged: side.place.askNow('snapshot', { url: root, ref: 'v1', into: tagged }),
        taggedFiles: filesIn(tagged),
        left: fs.readdirSync(area).sort(),
      };
    },
    says: {
      base: 'commit-1',
      head: { answer: { commit: 'commit-2', ref: 'main' } },
      headFiles: { 'a.txt': 'later\n', 'dir/in.txt': 'x\n' },
      left: ['head', 'repo', 'tagged'],
      tagged: { answer: { commit: 'commit-1', ref: 'v1' } },
      taggedFiles: { 'a.txt': 'one\n', 'dir/in.txt': 'x\n' },
    },
  },
  {
    name: 'REFUSED: a ref the repository lacks, a folder that holds something, a relative folder, and a URL that names no repository, each left as it was',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const held = path.join(area, 'held');
      fs.mkdirSync(held);
      fs.writeFileSync(path.join(held, 'note.txt'), 'kept\n');
      const ask = (url: string, ref: string | null, into: string) => side.place.askNow('snapshot', { url, ref, into });
      return {
        outcomes: [
          ask(root, 'nope', path.join(area, 'out')),
          ask(root, null, held),
          ask(root, null, 'relative/out'),
          ask(path.join(area, 'none'), null, path.join(area, 'out')),
        ],
        held: filesIn(held),
        left: fs.readdirSync(area).sort(),
      };
    },
    says: {
      held: { 'note.txt': 'kept\n' },
      left: ['held', 'repo'],
      outcomes: [{ refused: true }, { refused: true }, { refused: true }, { refused: true }],
    },
  },
];

/** What `beside` of `workspace` answers to write: whether each path is there, and any lies outside it, since each place names its own. */
function writtenBeside({ place }: Side, workspace: string) {
  const outcome = place.askNow('beside', { workspace, run: null });
  if (!('answer' in outcome)) return outcome satisfies unknown;
  const written = outcome.answer.beside.filter((b) => b.access === 'write').map((b) => b.path);
  return {
    there: written.every((p) => path.isAbsolute(p) && fs.existsSync(p)),
    outside: written.some((p) => path.relative(fs.realpathSync(workspace), fs.realpathSync(p)).startsWith('..')),
  } satisfies unknown;
}

const BESIDE: readonly Walk[] = [
  {
    name: 'a workspace writes outside it, each path there; the main checkout and a folder in no repository write nothing outside',
    walk: (side, area) => {
      const { root } = repoIn(side, area);
      const { at } = cut(side, area, root, 'one');
      fs.mkdirSync(path.join(area, 'plain'));
      return {
        workspace: writtenBeside(side, at),
        main: writtenBeside(side, root),
        plain: side.place.askNow('beside', { workspace: path.join(area, 'plain'), run: null }),
      };
    },
    says: { workspace: { outside: true, there: true }, main: { outside: false, there: true }, plain: { answer: { beside: [] } } },
  },
  {
    name: 'REFUSED: a path that is no directory has nothing beside it',
    walk: (side, area) => {
      fs.writeFileSync(path.join(area, 'file'), '');
      return ['none', 'file'].map((name) => side.place.askNow('beside', { workspace: path.join(area, name), run: null }));
    },
    says: [{ refused: true }, { refused: true }],
  },
];

/** The contract: every verb's walks. A verb of `PLACE_VERBS` with no entry does not compile, and one with none fails `unwalked`. */
export const WALKS: { readonly [V in PlaceVerb]: readonly Walk[] } = {
  root: ROOT,
  open: OPEN,
  follow: FOLLOW,
  locate: LOCATE,
  fetch: FETCH,
  make: MAKE,
  beside: BESIDE,
  handoff: HANDOFF,
  read: READ,
  report: REPORT,
  changed: CHANGED,
  list: LIST,
  search: SEARCH,
  log: LOG,
  standing: STANDING,
  trial: TRIAL,
  inventory: INVENTORY,
  remove: REMOVE,
  export: EXPORT,
  seal: SEAL,
  clone: CLONE,
  snapshot: SNAPSHOT,
  init: INIT,
};

/** The verbs of `verbs` that `walks` holds no walk for. */
export const unwalked = (verbs: readonly string[], walks: Readonly<Record<string, readonly Walk[] | undefined>>) =>
  verbs.filter((verb) => !walks[verb]?.length) satisfies string[];

/** What `walk` answers on `side`, in an area of its own, as both sides say it. */
function walked(walk: Walk, side: Side) {
  const area = scratch('wf-place-walk-');
  return told(walk.walk(side, area), area) satisfies unknown;
}

/** The walks of `verb` that a side `sideOf` makes, a new one for each, does not answer as the contract says, by name. */
export const failing = (verb: PlaceVerb, sideOf: () => Side) =>
  WALKS[verb]
    .filter((walk) => {
      try {
        assert.deepStrictEqual(walked(walk, sideOf()), walk.says);
        return false;
      } catch {
        return true;
      }
    })
    .map((walk) => walk.name) satisfies string[];

/**
 * Every walk of the contract as a test of the side `sideOf` makes, a new one for each: its name, `<verb>: <walk>`, and its body. The
 * file of a side declares each with `test`, so the runner counts the test as that file's.
 */
export const walksOn = (sideOf: () => Side) =>
  Object.entries(WALKS).flatMap(([verb, walks]) =>
    walks.map((walk) => [`${verb}: ${walk.name}`, () => assert.deepStrictEqual(walked(walk, sideOf()), walk.says)] as const),
  ) satisfies (readonly [name: string, body: () => void])[];
