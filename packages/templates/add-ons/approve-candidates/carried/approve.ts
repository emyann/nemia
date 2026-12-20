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
 * paths in its body. With `--github true` the branch is then pushed by `pull-request.ts branch`, the template's, beside this file in a run,
 * so the pull request the implement step opened holds the commit; with `--github false` nothing is pushed, and the landing
 * takes the branch from the checkout. It answers `{ "summary": <a line>, "approved": <count>, "commit": <sha or null> }` (`answerOf`),
 * the summary being what the run shows of the try, never the paths, which its commit already holds: the runtime keeps 4096 bytes of
 * an answer, and one cut there leaves the node unsigned.
 *
 * A try after one that committed the approval and then ended unsigned or failed (its push refused, say) runs the command no more,
 * since the candidates it named are moved and the command would refuse them: where the branch holds a commit of exactly this
 * approval and none of the named candidates is left (`approvedAt`), it pushes and answers that commit.
 *
 * Refuses, exit 78 (`PERSONS_EXIT`), a try of the step answers nothing for: a workspace with uncommitted changes, which the
 * command would commit as its own; and a closeout that is not there or not JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

/** A reason the node is refused: said on stderr, exit 1, or `PERSONS_EXIT` where its `cause` is that. */
class Refusal extends Error {}

/** The exit of a refusal only a person answers, which no try of the step does. */
const PERSONS_EXIT = 78;

/** Run `cmd` with `args`, bounded to two minutes, reading nothing from stdin. */
function run(cmd: string, args: string[]) {
  const ran = spawnSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 });
  return { status: ran.status, out: ran.stdout ?? '', err: (ran.stderr ?? '').trim() || (ran.error?.message ?? '') };
}

/** What git printed for `args`, trimmed; refuses, saying what could not be told, when git fails. */
function git(what: string, ...args: string[]) {
  const ran = run('git', args);
  if (ran.status !== 0) throw new Refusal(`cannot tell ${what}, since \`git ${args.join(' ')}\` failed: ${ran.err}`);
  return ran.out.trim();
}

/** The subject of the approval's commit, its body the named paths. */
const SUBJECT = 'Approve the candidates review named';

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

/**
 * The body of the approval's commit: the named paths, a line each, or that none was named.
 * @param paths The candidates review named.
 */
const bodyOf = (paths: readonly string[]) => paths.join('\n') || 'no candidate named';

/**
 * The one line the try is shown by: how many candidates it approved and at which commit, or that none was named.
 * @param paths The candidates review named.
 * @param commit The approval's commit, or null where the command changed nothing.
 */
function summaryOf(paths: readonly string[], commit: string | null) {
  if (paths.length === 0) return 'Nothing to approve';
  const approved = `Approved ${paths.length} candidate${paths.length === 1 ? '' : 's'}`;
  return commit === null ? `${approved}: nothing changed to commit` : `${approved} at ${commit}`;
}

/**
 * What the node answers in `WF_ANSWER`: its summary, how many candidates it approved and the commit that holds them, or null where it
 * committed none. Its size does not grow with the count, so the runtime's cap on an answer never cuts it.
 * @param paths The candidates review named.
 * @param commit The approval's commit, or null where the command changed nothing.
 */
export const answerOf = (paths: readonly string[], commit: string | null) =>
  `${JSON.stringify({ summary: summaryOf(paths, commit), approved: paths.length, commit })}\n`;

/**
 * The commit of an approval of exactly `paths` that the branch already holds, where none of them is left in the workspace `at`: what a
 * try after one that committed it and ended unsigned finds. Undefined where none was named, one is still there, or no commit matches.
 * @param at The workspace.
 * @param paths The candidates review named.
 */
function approvedAt(at: string, paths: readonly string[]) {
  if (paths.length === 0 || paths.some((one) => fs.existsSync(path.join(at, one)))) return undefined;
  const log = git('the approvals the branch holds', 'log', '--fixed-strings', `--grep=${SUBJECT}`, '--format=%H%x00%B%x01');
  const wanted = `${SUBJECT}\n\n${bodyOf(paths)}`;
  for (const entry of log.split('\x01')) {
    const [sha, message] = entry.trim().split('\0');
    if (sha && message?.trim() === wanted) return sha;
  }
  return undefined;
}

/**
 * Push the branch where the node lands on GitHub, through `pull-request.ts branch` beside this file.
 * @param github Whether the factory lands on GitHub.
 */
function pushed(github: boolean) {
  if (!github) return;
  const ran = run('node', [path.join(import.meta.dirname, 'pull-request.ts'), 'branch']);
  if (ran.status !== 0)
    throw new Refusal(`pull-request.ts branch refused the push: ${ran.err || ran.out}`, {
      cause: ran.status === PERSONS_EXIT ? PERSONS_EXIT : undefined,
    });
}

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
  const already = approvedAt(process.cwd(), named);
  if (already !== undefined) {
    console.log(
      `approve: the approval of ${named.length} candidate${named.length === 1 ? '' : 's'} is already committed at ${already}: the command is not run again`,
    );
    pushed(github);
    if (process.env.WF_ANSWER) fs.writeFileSync(process.env.WF_ANSWER, answerOf(named, already));
    return;
  }
  const ran = spawnSync('sh', ['-c', lineOf(command, named)], { stdio: 'inherit' });
  if (ran.status !== 0)
    throw new Refusal(
      `the approve command exited ${ran.status ?? 'by a signal'}: read what it said above, name the candidates review approves, and \`nemia retry\``,
    );
  let commit: string | null = null;
  if (git("the workspace's state", 'status', '--porcelain') !== '') {
    git('the change to stage', 'add', '-A');
    git('the commit', 'commit', '-q', '-m', SUBJECT, '-m', bodyOf(named));
    commit = git('the commit made', 'rev-parse', 'HEAD');
    console.log(`approve: committed the approval of ${named.length} candidate${named.length === 1 ? '' : 's'} at ${commit}`);
  } else console.log('approve: the command changed nothing');
  pushed(github);
  if (process.env.WF_ANSWER) fs.writeFileSync(process.env.WF_ANSWER, answerOf(named, commit));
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
