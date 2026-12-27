/**
 * How the git place reads git's object store, which touches no checkout: what a command printed as text or as bytes, a question whose no
 * is an answer, and the commit a name stands for. A command git refuses is `Refused`, which `refusing` turns into the place's refusal.
 */
import { type Asking, type Command, failedWords, printed, printedBytes, refused } from './git.ts';

/** A git command that failed with an exit status: the place's refusal, in git's words. */
export class Refused extends Error {}

/**
 * Git asked of `repo` with `args`, its paths printed unquoted and each path of `args` taken as written, never as a pattern, unless
 * `literal` is false.
 * @param repo The repository's folder.
 * @param args Git's arguments, the command first.
 * @param input What git reads on its stdin.
 * @param literal Whether each path is taken as written.
 */
export const command = (repo: string, args: readonly string[], input?: string, literal = true) =>
  ({
    cmd: 'git',
    cwd: repo,
    args: ['-c', 'core.quotePath=false', ...(literal ? ['--literal-pathspecs'] : []), ...args],
    ...(input === undefined ? {} : { input }),
  }) satisfies Command;

/**
 * The path git reads as the pattern `match` of a whole path from the root: `*` and `?` stay within a folder, and `**` crosses them.
 * @param match The pattern.
 */
export const patternOf = (match: string) => `:(top,glob)${match}`;

/** Every path of a commit, wherever in the repository git is asked from. */
export const EVERY_PATH = ':(top)';

/**
 * The path `path` as written, read from the root wherever in the repository git is asked from, by a command whose paths are patterns.
 * @param path The path, from the repository's root.
 */
export const pathOf = (path: string) => `:(top,literal)${path}`;

/** What `asking` of git `name` answers; a failure with an exit status is `Refused`, and any other is thrown as it is. */
function* orRefused<A>(name: string | undefined, asking: Asking<A>) {
  try {
    return yield* asking;
  } catch (err) {
    if (typeof (err as { status?: unknown }).status === 'number') throw new Refused(`git ${name} failed: ${failedWords(err)}`);
    throw err;
  }
}

/**
 * Git's stdout as the text it printed.
 * @param repo The repository's folder.
 * @param args Git's arguments, the command first.
 * @param literal Whether each path of `args` is taken as written, as it is unless one is a pattern (`patternOf`).
 */
export const textOf = (repo: string, args: readonly string[], literal = true) =>
  orRefused(args[0], printed(command(repo, args, undefined, literal)));

/**
 * Git's stdout as the bytes it printed.
 * @param repo The repository's folder.
 * @param args Git's arguments, the command first.
 * @param input What git reads on its stdin.
 */
export const bytesOf = (repo: string, args: readonly string[], input: string) =>
  orRefused(args[0], printedBytes(command(repo, args, input)));

/**
 * Git's stdout, trimmed, or undefined when git exits with a status: a question whose no is an answer. Git that cannot start is thrown.
 * @param repo The repository's folder.
 * @param args Git's arguments, the command first.
 */
export function* asked(repo: string, args: readonly string[]) {
  try {
    return (yield* textOf(repo, args)).trim();
  } catch (err) {
    if (err instanceof Refused) return undefined;
    throw err;
  }
}

/** A commit's whole id. Git verifies `^<rev>` too, and prints it as an exclusion, which is no commit. */
const WHOLE_ID = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * The commit `rev` names in `repo`, or undefined where git has none.
 * @param repo The repository's folder.
 * @param rev A branch, a tag or a commit's id.
 */
export function* commitOf(repo: string, rev: string) {
  const id = yield* asked(repo, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${rev}^{commit}`]);
  return id !== undefined && WHOLE_ID.test(id) ? id : undefined;
}

/**
 * What `body` answers, or the place's refusal where a command of its was `Refused`.
 * @param body A verb's reading of the object store.
 */
export function* refusing<A>(body: Asking<A>) {
  try {
    return yield* body;
  } catch (err) {
    if (err instanceof Refused) return refused(err.message);
    throw err;
  }
}
