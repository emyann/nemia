/**
 * `report`: what each result branch changed against a run's base, read in git's object store alone, which touches no checkout. Takes `{
 * repo, baseRef, onto, branches, diffOf, atBase }`, the last two lists of paths from the repository's root; answers `Changes`: `at`, the
 * base, the commit `onto` names now (null where git has none), each branch's tip and the commit it is measured from (`from`); `files`,
 * each branch's changed files since that commit, renames found, with null counts for a binary file; `diffs`, for each branch, the whole
 * diff of each path of `diffOf` it changed, a rename's two ends as one; and `atBase`, the text of each path of `atBase` at the base, null
 * where none is.
 *
 * A branch merged onto `onto`, or onto the branch `onto` follows, is measured from the commit it shares with the first parent of the
 * merge that brought it in (`mergeCommitOf`). One not merged is measured from the latest commit it shares with `onto`, the branch
 * `onto` follows or `baseRef`: a later base merged into it, from here or from the remote, moves no `baseRef`. So its changes are its own
 * whatever the base gained. One `onto` was fast-forwarded onto is measured from the commit it shares with `baseRef`.
 *
 * A branch git does not have is left out of every answer, never answered as one that changed nothing. Refuses a repository that is no
 * directory, a base git cannot read, a branch that shares no commit with what it is measured from, and a git command that fails, in git's
 * words. Throws when git cannot be started at all.
 */
import { isDirectory, refused } from '../git.ts';
import { mergeCommitOf } from '../merge-commit.ts';
import { asked, commitOf, Refused, refusing, textOf } from '../objects.ts';
import type { ChangedFile, FileChange, PlaceRequests } from '../../../src/place/place.ts';

/** What git's object store holds at `rev:path`: `blob`, `tree`, another kind, or undefined for nothing. */
const kindAt = (repo: string, rev: string, file: string) => asked(repo, ['cat-file', '-t', `${rev}:${file}`]);

/** `--numstat -z` read into counts and paths, in git's order: a rename's record is its counts, then an empty path, then both ends. */
function numstat(out: string) {
  const tokens = out.split('\0');
  const counted: Omit<ChangedFile, 'status'>[] = [];
  const count = (n: string | undefined) => (n === '-' ? null : Number(n));
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === undefined || token === '') break;
    const [added, removed, ...rest] = token.split('\t');
    const path = rest.join('\t');
    const counts = { added: count(added), removed: count(removed) };
    if (path) counted.push({ ...counts, path });
    else {
      const [from, to] = [tokens[i + 1], tokens[i + 2]];
      if (from === undefined || to === undefined) throw new Refused(`git's numstat ends inside a rename's record`);
      counted.push({ ...counts, from, path: to });
      i += 2;
    }
  }
  return counted;
}

/**
 * Git's status letter for a file of a range, in the place's word for it; a letter git prints only for a merge or a broken pair has none.
 */
const CHANGE_OF: Readonly<Record<string, FileChange>> = {
  A: 'added',
  M: 'modified',
  D: 'removed',
  R: 'renamed',
  C: 'copied',
  T: 'changed',
};

/**
 * `--name-status -z` read into each file's change, in git's order: a rename or copy names both ends. A letter the place has no word for
 * is `Refused`, never passed on as git spelled it.
 */
function nameStatus(out: string) {
  const tokens = out.split('\0');
  const named: { status: FileChange; path: string }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === undefined || token === '') break;
    const letter = token.charAt(0);
    const status = CHANGE_OF[letter];
    if (status === undefined)
      throw new Refused(
        `git's name-status says ${letter} of a file, a change the place has no word for: report the range without it, or name it in FileChange (src/place/place.ts)`,
      );
    const both = status === 'renamed' || status === 'copied';
    const path = tokens[i + (both ? 2 : 1)];
    if (path === undefined) throw new Refused(`git's name-status ends inside the record of ${letter}`);
    named.push({ status, path });
    i += both ? 2 : 1;
  }
  return named;
}

/** The files `range` changed, renames found: each with its status and counts, or `Refused` when git's two readings disagree. */
function* filesOf(repo: string, range: string) {
  const diff = ['diff', '--no-color', '--no-ext-diff', '--find-renames', '-z'];
  const counts = numstat(yield* textOf(repo, [...diff, '--numstat', range, '--']));
  const statuses = nameStatus(yield* textOf(repo, [...diff, '--name-status', range, '--']));
  const paired = counts.flatMap((c, i) => {
    const named = statuses[i];
    return named !== undefined && named.path === c.path ? [{ ...c, status: named.status }] : [];
  });
  if (counts.length !== statuses.length || paired.length !== counts.length)
    throw new Refused(`git's numstat and name-status of ${range} name different files`);
  return paired;
}

/** The diff of `files` over `range`, as git prints it: every file named by both ends of its rename, else by its path. */
const printedDiff = (repo: string, range: string, files: readonly ChangedFile[]) =>
  textOf(repo, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--find-renames',
    range,
    '--',
    ...files.flatMap((f) => (f.from ? [f.from, f.path] : [f.path])),
  ]);

/**
 * One printed diff cut into its files, in git's order: no line of a file's text starts with `diff --git`, since each has a sign or a space
 * before it.
 */
const filesPrinted = (diff: string) => diff.split(/(?<=\n)(?=diff --git )/).filter(Boolean);

/**
 * The whole diff of each path of `diffOf` that `files` changed, by that path; a rename's diff names both ends, as one. Git is asked once
 * for them all, since each start of git holds a process that asks at once, and a branch may name hundreds. Where what it printed is not
 * one diff for each file in their order (a file that became a link prints two), each is asked by itself.
 */
function* diffsOf(repo: string, range: string, files: readonly ChangedFile[], diffOf: readonly string[]) {
  const wanted = files.filter((f) => diffOf.includes(f.path) || (f.from !== undefined && diffOf.includes(f.from)));
  if (!wanted.length) return {};
  const printed = filesPrinted(yield* printedDiff(repo, range, wanted));
  const paired = printed.length === wanted.length && wanted.every((f, i) => printed[i]?.split('\n', 1)[0]?.endsWith(f.path));
  const byFile = new Map<ChangedFile, string>();
  for (const [i, file] of wanted.entries()) byFile.set(file, paired ? (printed[i] ?? '') : yield* printedDiff(repo, range, [file]));
  const diffs: Record<string, string> = {};
  for (const path of diffOf) {
    const file = files.find((f) => f.path === path || f.from === path);
    const diff = file && byFile.get(file);
    if (diff !== undefined) diffs[path] = diff;
  }
  return diffs;
}

/** The text of each path of `paths` at `rev`, or null where it has no file. */
function* textsAt(repo: string, rev: string, paths: readonly string[]) {
  const texts: Record<string, string | null> = {};
  for (const p of paths)
    texts[p] = (yield* kindAt(repo, rev, p)) === 'blob' ? yield* textOf(repo, ['cat-file', 'blob', `${rev}:${p}`]) : null;
  return texts;
}

/** The commits `git rev-list` prints of `args`, in its order. */
function* commitsOf(repo: string, args: readonly string[]) {
  return (yield* textOf(repo, ['rev-list', ...args, '--'])).split('\n').filter(Boolean);
}

/** The latest commit `tip` shares with any of `others`, as git's three-dot range finds it of one; `Refused` where it shares none. */
function* sharedBy(repo: string, tip: string, others: readonly string[]) {
  const shared = yield* asked(repo, ['merge-base', tip, ...others]);
  if (!shared) throw new Refused(`${tip} shares no commit with ${others.join(' or ')} in ${repo}`);
  return shared;
}

/**
 * The commit the branch at `tip` shared with `onto` when a merge brought it in, or undefined where no merge did: one not on `onto`, or
 * one `onto` was fast-forwarded onto, whose next commit follows the tip itself.
 */
function* mergedFrom(repo: string, tip: string, onto: string) {
  const past = `${tip}..${onto}`;
  const holding = yield* commitsOf(repo, ['--ancestry-path', past]);
  if (!holding.length) return undefined;
  const merge = mergeCommitOf(yield* commitsOf(repo, ['--first-parent', '--reverse', past]), holding);
  if (merge === null) return undefined;
  const from = yield* sharedBy(repo, tip, [`${merge}^1`]);
  return from === tip ? undefined : from;
}

/** The commit the branch at `tip` is measured from, `ontos` being where `onto` and the branch it follows are: see the file's head. */
function* measuredFrom(repo: string, base: string, ontos: readonly string[], tip: string) {
  if (tip === base) return base;
  for (const onto of ontos) {
    const merged = yield* mergedFrom(repo, tip, onto);
    if (merged !== undefined) return merged;
  }
  const shared = yield* sharedBy(repo, tip, [base, ...ontos]);
  return shared === tip ? yield* sharedBy(repo, tip, [base]) : shared;
}

/** What the branches git has changed against the base, each part of `Changes` read in turn. */
function* changes({ repo, baseRef, onto, branches, diffOf, atBase }: PlaceRequests['report']) {
  const base = yield* commitOf(repo, baseRef);
  if (!base) return refused(`git cannot read the base ${baseRef} in ${repo}`);
  const ontoNow = yield* commitOf(repo, onto);
  const ontos = [...new Set([ontoNow, yield* commitOf(repo, `${onto}@{upstream}`)])].filter((at) => at !== undefined);
  const tips: Record<string, string> = {};
  const from: Record<string, string> = {};
  for (const branch of branches) {
    const tip = yield* commitOf(repo, branch);
    if (!tip) continue;
    tips[branch] = tip;
    from[branch] = yield* measuredFrom(repo, base, ontos, tip);
  }
  const files: Record<string, ChangedFile[]> = {};
  const diffs: Record<string, Record<string, string>> = {};
  for (const [b, tip] of Object.entries(tips)) {
    const range = `${from[b]}..${tip}`;
    files[b] = yield* filesOf(repo, range);
    diffs[b] = yield* diffsOf(repo, range, files[b], diffOf);
  }
  const at = { baseRef, onto: ontoNow ?? null, tips, from };
  return { at, files, diffs, atBase: yield* textsAt(repo, baseRef, atBase) };
}

/** The verb's body. */
export function* report(request: PlaceRequests['report']) {
  if (!isDirectory(request.repo)) return refused(`${request.repo} is not a directory, so nothing a branch in it changed can be read`);
  return yield* refusing(changes(request));
}
