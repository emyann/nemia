/**
 * The calls outside `src/store-files/` that still hand `fs` a path the store keeps, by file, and what each file does there, which is what
 * moves into the layer (`store-paths.test.ts`). The counts only shrink, and no file joins: what a change needs of a kept path is a function
 * of the layer's `paths.store.ts`.
 */
export const STORE_PATHS_BASELINE: Readonly<Record<string, { readonly sites: number; readonly why: string }>> = {
  'packages/agent-orchestrator/src/agents/agents.store.ts': {
    sites: 2,
    why: 'what a frozen skill applies to, read in the frozen files a run holds',
  },
  'packages/agent-orchestrator/src/artifacts/artifacts.store.ts': {
    sites: 9,
    why: "a closeout written and a named file copied into a step's files folder",
  },
  'packages/agent-orchestrator/src/cards/cards.store.ts': {
    sites: 2,
    why: "the inbox's card files of before cards had rows, looked at for their import",
  },
  'packages/agent-orchestrator/src/check/check.store.ts': {
    sites: 3,
    why: "a check's closeout and output, written among the checks' logs",
  },
  'packages/agent-orchestrator/src/command-node/command-node.verb.ts': {
    sites: 4,
    why: 'the files folder and the answer file of a node that runs a command',
  },
  'packages/agent-orchestrator/src/decide/decision.verb.ts': { sites: 3, why: 'the cards beside a run, read for a decision' },
  'packages/agent-orchestrator/src/exec/exec.verb.ts': { sites: 1, why: "a run's cache, made for a command run in it" },
  'packages/agent-orchestrator/src/forget/forget.verb.ts': { sites: 2, why: "the checks' logs of a run forgotten" },
  'packages/agent-orchestrator/src/forget/prune/deps.verb.ts': {
    sites: 5,
    why: 'the dependencies in worktrees and the caches, sized and removed',
  },
  'packages/agent-orchestrator/src/forget/prune/prune.verb.ts': {
    sites: 2,
    why: "a run's folder of worktrees looked at, and its cache removed",
  },
  'packages/agent-orchestrator/src/frozen/converted.verb.ts': { sites: 1, why: 'a frozen folder looked for before it is converted' },
  'packages/agent-orchestrator/src/frozen/former.store.ts': {
    sites: 11,
    why: 'the layout runs were frozen in before the frozen store, read and moved aside: it goes with the last of them',
  },
  'packages/agent-orchestrator/src/frozen/steps.store.ts': { sites: 1, why: 'the steps a run froze, read' },
  'packages/agent-orchestrator/src/joined/conclusions.store.ts': { sites: 4, why: 'the conclusions a join writes in its files folder' },
  'packages/agent-orchestrator/src/object/run.verb.ts': {
    sites: 3,
    why: "whether a run's worktrees and files are there, said on its page",
  },
  'packages/agent-orchestrator/src/record/places.store.ts': { sites: 1, why: 'the folder a run without a repository works in, made' },
  'packages/agent-orchestrator/src/resource/files.store.ts': { sites: 1, why: 'a files folder looked for before a file of it is served' },
  'packages/agent-orchestrator/src/runs/records.store.ts': {
    sites: 1,
    why: 'a folder of a run with no row, so that no run is made over it',
  },
  'packages/agent-orchestrator/src/script/script.verb.ts': {
    sites: 3,
    why: 'the files folder and the request of a node that runs a script',
  },
  'packages/agent-orchestrator/src/setup/setup.verb.ts': { sites: 1, why: "whether a step's worktree is there" },
  'packages/agent-orchestrator/src/start/files.store.ts': {
    sites: 17,
    why: 'the bytes of the Files a person uploads, and the ones of before Files had rows',
  },
  'packages/agent-orchestrator/src/start/start.verb.ts': { sites: 4, why: 'the inputs and the cards a start copies beside its run' },
  'packages/agent-orchestrator/src/stats/stats.verb.ts': { sites: 1, why: "a frozen skill's text, weighed" },
  'packages/agent-orchestrator/src/teardown/teardown.verb.ts': { sites: 2, why: "whether a run's worktrees are there" },
  'packages/agent-orchestrator/src/tick/file.verb.ts': {
    sites: 5,
    why: "the files folder of a step and the folder of a check's logs, made as each is filed",
  },
  'packages/agent-orchestrator/src/tick/told.verb.ts': {
    sites: 4,
    why: "whether a run has files and inputs, and the names of its steps' folders and its inputs, told to a program",
  },
  'packages/agent-orchestrator/src/workspace/worktree.store.ts': {
    sites: 4,
    why: 'dependencies moved aside to be cleared, under the worktrees',
  },
};
