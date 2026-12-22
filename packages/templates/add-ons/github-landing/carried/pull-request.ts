/**
 * `node pull-request.ts declares-ci` — whether a CI context will judge this round, which the `local` check of the implement steps asks:
 * exit 0 where `HEAD`'s tree, or else the base's as the repository's own checkout has it (`main-worktree/HEAD`), declares a CI workflow
 * under `.github/workflows` (`declaresCi`, `ci-log.ts`), and 1 where neither does, so the check runs the factory's local check, no context
 * being to come. A change that removes the base's CI workflow is still waited on: the gate is the base's, and no change turns it off.
 *
 * It reads git alone, with no network and no sign-in, so it answers the same inside a wall. The push and the pull request are the
 * `ci-watch` program's (`pushed.ts`). It imports its siblings `ci-log.ts` and `exec.ts` and no other: a run freezes the carried folder
 * whole (`$WF_CARRIED_FILES`), so they are beside it wherever it runs. The template's own files ask whether this one is there to tell a
 * factory that lands on GitHub, so it keeps its name.
 */
import { declaresCi } from './ci-log.ts';
import { Refusal, git } from './exec.ts';

/** The base as this repository's own checkout has it, read from any worktree of it. */
const BASE = 'main-worktree/HEAD';

/** Whether the tree of `rev`, a revision of this checkout, declares a CI workflow. */
const declaredAt = (rev: string) =>
  declaresCi(git(`the files of ${rev}`, 'ls-tree', '-r', '--name-only', rev, '--', '.github/workflows').split('\n'));

/** What judges the round, in words; refuses where neither tree declares a CI workflow. The base is read only where HEAD declares none. */
function judge() {
  if (declaredAt('HEAD')) return 'HEAD declares a CI workflow in .github/workflows: its context judges the round';
  if (declaredAt(BASE))
    return (
      "HEAD declares no CI workflow, and the base does: the base's context judges the round, which a change that removes its workflow " +
      'does not turn off'
    );
  throw new Refusal(
    'neither HEAD nor the base declares a CI workflow under .github/workflows, so no context will come: the local check judges it',
  );
}

/** The whole run: exit 0 with what judges the round on stdout, or the refusal on stderr and 1. */
function main() {
  const [verb = '', ...rest] = process.argv.slice(2);
  try {
    if (verb !== 'declares-ci' || rest.length)
      throw new Refusal(`\`${[verb, ...rest].join(' ')}\` is nothing this script does: type \`declares-ci\` alone`);
    process.stdout.write(`nemia ci: ${judge()}\n`);
    return 0;
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`nemia ci: ${err.message}\n`);
    return 1;
  }
}

process.exitCode = main();
