/**
 * `node approve.ts --github <true|false> --command "<command>"` — what the approve-candidates node of `build` and `quick` runs
 * after review has passed and before the landing: it has the repository's own command approve the candidates review named,
 * commits what the command changed, and, on GitHub, pushes the commit through `pull-request.ts branch` so the condition `ci`
 * judges it. It runs with no session, in the workspace of its first parent, told that parent's closeout (`WF_CLOSEOUT`) and the
 * file it answers in (`WF_ANSWER`).
 *
 * A candidate is a file an implement step drew beside a file the repository's own checks compare against (a picture, a
 * snapshot), which the step may not write over. Review's closeout names each it approves, `approved[].candidate`, a path
 * from the workspace's root, at the closeout's top, as a command node reads it flat. The command is the factory's
 * `approveCommand`, run through the shell with each of those paths single-quoted after it, and run even where review named
 * none, so a candidate left unnamed is refused by it. Where it exits non-zero this exits 1: the node fails and the run waits
 * on a person. Where it changes nothing, nothing is committed.
 *
 * Where the command changed the tree, one commit holds the change, under the subject "Approve the candidates review named", the
 * paths in its body. With `--github true` the branch is then pushed by `pull-request.ts branch`, which sits beside this file,
 * so the pull request the implement step opened holds the commit; with `--github false` nothing is pushed, and the landing
 * takes the branch from the checkout. It answers `{ "approved": [<paths>] }`.
 *
 * Refuses, exit 78 (`PERSONS_EXIT`), a try of the step answers nothing for: a workspace with uncommitted changes, which the
 * command would commit as its own; and a closeout that is not there or not JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PERSONS_EXIT, Refusal, git, run } from './exec.ts';

/**
 * The paths review named, from its closeout's text: each `candidate` of the top-level `approved`; none where it names none.
 * @param text The closeout's JSON.
 */
export function namedIn(text: string) {
  let closeout: { approved?: { candidate?: unknown }[] };
  try {
    closeout = JSON.parse(text) as typeof closeout;
  } catch {
    throw new Refusal(`the parent's closeout (WF_CLOSEOUT) is not JSON: run the review step again, \`nemia retry\``, {
      cause: PERSONS_EXIT,
    });
  }
  return (closeout.approved ?? []).flatMap((one) => (typeof one.candidate === 'string' ? [one.candidate] : []));
}

/**
 * The shell line that runs `command` on `paths`, each single-quoted.
 * @param command The factory's approve command.
 * @param paths The candidates review named.
 */
export const lineOf = (command: string, paths: readonly string[]) =>
  [command, ...paths.map((one) => `'${one.replaceAll("'", "'\\''")}'`)].join(' ');

function main(argv: string[]) {
  const at = (flag: string) => argv[argv.indexOf(flag) + 1];
  const command = at('--command');
  const github = at('--github') === 'true';
  if (argv.indexOf('--command') < 0 || command === undefined)
    throw new Refusal('name the factory\'s approve command: node approve.ts --github <true|false> --command "<command>"');
  const closeout = process.env.WF_CLOSEOUT;
  if (!closeout || !fs.existsSync(closeout))
    throw new Refusal(`WF_CLOSEOUT names no closeout (${closeout ?? 'unset'}): run this node in a run, after review`, {
      cause: PERSONS_EXIT,
    });
  const named = namedIn(fs.readFileSync(closeout, 'utf8'));
  if (git("the workspace's state", 'status', '--porcelain') !== '')
    throw new Refusal(
      'the workspace holds uncommitted changes, which the approval would commit as its own: commit or discard them, then `nemia retry`',
      { cause: PERSONS_EXIT },
    );
  const ran = spawnSync('sh', ['-c', lineOf(command, named)], { stdio: 'inherit' });
  if (ran.status !== 0)
    throw new Refusal(
      `the approve command exited ${ran.status ?? 'by a signal'}: read what it said above, name the candidates review approves, and \`nemia retry\``,
    );
  if (git("the workspace's state", 'status', '--porcelain') !== '') {
    git('the change to stage', 'add', '-A');
    git('the commit', 'commit', '-q', '-m', 'Approve the candidates review named', '-m', named.join('\n') || 'no candidate named');
    console.log(`approve: committed the approval of ${named.length} candidate${named.length === 1 ? '' : 's'}`);
  } else console.log('approve: the command changed nothing');
  if (github) {
    const pushed = run('node', [path.join(import.meta.dirname, 'pull-request.ts'), 'branch']);
    if (pushed.status !== 0)
      throw new Refusal(`pull-request.ts branch refused the push: ${pushed.err || pushed.out}`, {
        cause: pushed.status === PERSONS_EXIT ? PERSONS_EXIT : undefined,
      });
  }
  if (process.env.WF_ANSWER) fs.writeFileSync(process.env.WF_ANSWER, `${JSON.stringify({ approved: named })}\n`);
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    console.error(`approve: ${err.message}`);
    process.exitCode = err.cause === PERSONS_EXIT ? PERSONS_EXIT : 1;
  }
}
