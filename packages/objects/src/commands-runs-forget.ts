/**
 * The words of the run's verb that lets go of the space runs that are over hold: `nemia prune` (listed first and freed on `--yes` or a
 * person's y). A run itself is forgotten by `nemia delete runs/<id>`. Pure.
 */
import type { CommandWords } from './command.ts';
import { NAMESPACE_FOUND, RUN_NAMED } from './commands-flags.ts';

/** `nemia prune`: the space runs that are over hold, listed with its size and freed on `--yes`, or on y at the prompt. */
export const PRUNE_WORDS = {
  name: 'prune',
  served: [{ endpoint: 'runs.prune' }, { endpoint: 'server.pruneStrays', tool: false }],
  usage: '[<runId> ...] [--unmerged] [--artifacts] [--yes] | --strays [--yes]',
  help: [
    'free the space runs that are over hold: their worktrees, removed',
    "through git, and nothing else — each run's record, branches and",
    'files are kept, and it stays on nemia get runs, nemia decide and the board,',
    'marked pruned. --artifacts removes its files too (runs/<id>/',
    'artifacts/: screenshots, logs), of a run whose worktrees are',
    'already gone as well; its record and branches are still kept.',
    'Lists what it would remove, with its size, and removes it on',
    '--yes, or on y at the prompt. With no run, every run. Refused',
    'while a run is not over, owes a hand-off, is a folder run, or has',
    'a worktree held, on no branch, or with changes no commit has;',
    'and a finished run not merged unless --unmerged, with --artifacts',
    'as without: its files are what a person reads to decide it.',
    "A retry, a round, an approval or a merge brings a pruned run's",
    'worktree back from its branch, without the files git ignores; with',
    '--artifacts, nothing more of it can run.',
    'A pruned run keeps what it froze, which goes only once the run is',
    'deleted (nemia delete runs) and no other run names it.',
    '--strays, alone, lists the files in the store that no run names:',
    'each with the date Nemia removes it, or none where it waits on your',
    'word, as after its database is put back from an older copy. Those',
    'listed that wait are then removed. A folder that holds a git',
    'repository is left for you to remove.',
  ],
  spec: {
    positionals: [{ key: 'runId', takes: 'many', kind: 'name', port: RUN_NAMED }],
    flags: [
      { flag: '--unmerged', kind: 'switch', key: 'unmerged' },
      { flag: '--artifacts', kind: 'switch', key: 'artifacts' },
      {
        flag: '--strays',
        kind: 'switch',
        key: 'strays',
        port: { off: 'only a person lets them go, at the shell' },
      },
      {
        flag: '--yes',
        kind: 'switch',
        key: 'yes',
        port: { off: 'it skips a question the shell asks; the port asks by the class of the call' },
      },
    ],
    unknown: (arg) =>
      `nemia prune does not take ${arg}. It takes the runs to prune — none is every run — then --unmerged, --artifacts and --yes: nemia prune [<runId> ...] [--unmerged] [--artifacts] [--yes]; or --strays, with --yes alone.`,
  },
  writes: true,
  class: 'ask',
  port: { own: { ...NAMESPACE_FOUND, preview: 'the shell previews before it asks' } },
  only: { side: 'cli', why: "the api serves it as the Run's `prune` of `objects`' Api, calling this handler" },
} as const satisfies CommandWords;
