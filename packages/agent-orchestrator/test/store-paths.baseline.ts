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
  'packages/agent-orchestrator/src/frozen/converted.verb.ts': { sites: 1, why: 'a frozen folder looked for before it is converted' },
  'packages/agent-orchestrator/src/frozen/former.store.ts': {
    sites: 11,
    why: 'the layout runs were frozen in before the frozen store, read and moved aside: it goes with the last of them',
  },
  'packages/agent-orchestrator/src/frozen/steps.store.ts': { sites: 1, why: 'the steps a run froze, read' },
  'packages/agent-orchestrator/src/stats/stats.verb.ts': { sites: 1, why: "a frozen skill's text, weighed" },
};
