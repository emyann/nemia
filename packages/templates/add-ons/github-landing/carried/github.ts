/**
 * How `ci-watch.ts` and `pushed.ts` ask GitHub, said once: a call of `gh` in a step's workspace, its answer read as JSON, and the
 * refusal of one that could not be read. It imports `exec.ts` alone, beside it: the run freezes the carried folder whole.
 */
import { Refusal, run } from './exec.ts';

/** The refusal where the api or GitHub could not be read, which says nothing of the work: said for the run, and the pass goes on. */
export class Unread extends Refusal {}

/**
 * What `gh` printed for `args` in `cwd`; refuses, naming what was asked, where `gh` fails or is not there.
 * @param cwd The folder `gh` resolves the repository from.
 * @param args The words after `gh`.
 */
export function gh(cwd: string, ...args: string[]) {
  const ran = run('gh', args, cwd);
  if (ran.missing) throw new Unread('no `gh` on the PATH: install it (https://cli.github.com) and run `gh auth login`');
  if (ran.status !== 0) throw new Unread(`\`gh ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/**
 * `text` parsed as JSON; refuses, naming `what`, where it is none.
 * @param what What was read, for the refusal.
 * @param text What the read printed.
 */
export function parsed<T>(what: string, text: string) {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Unread(`cannot read ${what}, which is no JSON: ${text.trim().slice(0, 200)}`);
  }
}
