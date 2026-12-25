/**
 * `changed`: the files a branch changed since the commit it shares with its base, each with what it holds now, read in git's object store
 * alone, which touches no checkout. Takes `{ repo, onto, branch }`; answers `{ base, tip, files }`: the commit the two share, the commit
 * the branch is at, and each file that differs between them, by path in order, with its change and its content: its mode and its
 * object's id, or null for one removed. No rename is followed: a file moved is one removed and one added.
 *
 * The commit shared is found against `onto` and the branch it follows, where it follows one: a base merged from its remote, ahead of
 * the local branch, brings no file of its own into the answer. Refuses a repository that is no directory, a branch or a base git has
 * not, two that share no commit, and a git command that fails, in git's words. Throws when git cannot be started at all.
 */
import { isDirectory, refused } from '../git.ts';
import { asked, commitOf, Refused, refusing, textOf } from '../objects.ts';
import type { FileAt, GateFileChange } from '../../../contracts/gate-files.contract.ts';
import type { PlaceRequests } from '../../../src/place/place.ts';

/** Git's status letter for a file of two trees compared without renames, in the place's word for it: a kind changed is a file modified. */
const CHANGE_OF: Readonly<Record<string, GateFileChange>> = { A: 'added', D: 'removed', M: 'modified', T: 'modified' };

/** `--raw -z` read into each file's change and content, in git's order: a record's modes, ids and letter, then its path. */
function rawFiles(out: string) {
  const tokens = out.split('\0').filter((token) => token !== '');
  const files: (FileAt & { readonly change: GateFileChange })[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    const [record = '', path] = [tokens[i], tokens[i + 1]];
    const [, mode, , id, letter = ''] = record.split(' ');
    const change = CHANGE_OF[letter];
    if (path === undefined || change === undefined)
      throw new Refused(`git's raw diff says ${record}, which names no change of a file the place reads: added, removed or modified`);
    files.push({ path, change, content: change === 'removed' ? null : `${mode}:${id}` });
  }
  return files;
}

/** `changed`: the files the branch changed since the commit it shares with its base. */
export function* changed({ repo, onto, branch }: PlaceRequests['changed']) {
  if (!isDirectory(repo)) return refused(`${repo} is not a directory, so nothing a branch in it changed can be read`);
  return yield* refusing(
    (function* () {
      const tip = yield* commitOf(repo, branch);
      if (tip === undefined) throw new Refused(`${branch} names no commit in ${repo}: is it a branch of that repository?`);
      const bases = [yield* commitOf(repo, onto), yield* commitOf(repo, `${onto}@{upstream}`)].filter((at) => at !== undefined);
      if (bases.length === 0) throw new Refused(`${onto} names no commit in ${repo}: is it a branch of that repository?`);
      const base = yield* asked(repo, ['merge-base', tip, ...bases]);
      if (base === undefined || base === '') throw new Refused(`${branch} and ${onto} share no commit in ${repo}`);
      const raw = yield* textOf(repo, [
        'diff-tree',
        '-r',
        '-z',
        '--raw',
        '--no-renames',
        '--no-abbrev',
        '--ignore-submodules=none',
        base,
        tip,
      ]);
      return { base, tip, files: rawFiles(raw) };
    })(),
  );
}
