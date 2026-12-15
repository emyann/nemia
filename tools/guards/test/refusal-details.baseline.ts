/**
 * The refusals the orchestrator builds with no `details` (`refusal-details.test.ts`), by file from the repository's root, each the count of
 * them there: seeded from the tree the day the guard was written. A refusal carries `details` (`packages/agent-orchestrator/CLAUDE.md`,
 * *Refusals*).
 *
 * It only shrinks: the area that gives a file's refusals their `details` lowers or removes its entry in the same commit, and an entry is
 * never added or raised.
 */
export const UNDETAILED: Readonly<Record<string, number>> = {
  'packages/agent-orchestrator/src/adopt/adopt.store.ts': 1,
  'packages/agent-orchestrator/src/adopt/adopt.verb.ts': 6,
  'packages/agent-orchestrator/src/apply/write.verb.ts': 1,
  'packages/agent-orchestrator/src/archive/archive.ts': 5,
  'packages/agent-orchestrator/src/audit/audit.verb.ts': 1,
  'packages/agent-orchestrator/src/await/commands.verb.ts': 2,
  'packages/agent-orchestrator/src/check-output/check-output.verb.ts': 6,
  'packages/agent-orchestrator/src/condition/condition.verb.ts': 5,
  'packages/agent-orchestrator/src/forget/commands.verb.ts': 5,
  'packages/agent-orchestrator/src/forget/forget.verb.ts': 1,
  'packages/agent-orchestrator/src/forget/prune/prune.verb.ts': 1,
  'packages/agent-orchestrator/src/gate/commands.verb.ts': 4,
  'packages/agent-orchestrator/src/gate/gate.verb.ts': 7,
  'packages/agent-orchestrator/src/gate/route.verb.ts': 3,
  'packages/agent-orchestrator/src/merge/merge.verb.ts': 3,
  'packages/agent-orchestrator/src/needs/commands.verb.ts': 4,
  'packages/agent-orchestrator/src/needs/fix.verb.ts': 14,
  'packages/agent-orchestrator/src/pause/commands.verb.ts': 1,
  'packages/agent-orchestrator/src/pause/pause-timeout.store.ts': 2,
  'packages/agent-orchestrator/src/pause/pause.store.ts': 5,
  'packages/agent-orchestrator/src/pause/pause.verb.ts': 1,
  'packages/agent-orchestrator/src/plan/plan.verb.ts': 1,
  'packages/agent-orchestrator/src/question/asked.verb.ts': 2,
  'packages/agent-orchestrator/src/record/places.store.ts': 1,
  'packages/agent-orchestrator/src/record/record.store.ts': 2,
  'packages/agent-orchestrator/src/retry/retry.verb.ts': 4,
  'packages/agent-orchestrator/src/round/round.verb.ts': 6,
  'packages/agent-orchestrator/src/runs/marks.store.ts': 1,
  'packages/agent-orchestrator/src/runs/records.store.ts': 4,
  'packages/agent-orchestrator/src/start/commands.verb.ts': 5,
  'packages/agent-orchestrator/src/start/context.ts': 5,
  'packages/agent-orchestrator/src/start/files.store.ts': 4,
  'packages/agent-orchestrator/src/start/start.verb.ts': 23,
  'packages/agent-orchestrator/src/steps/steps.verb.ts': 1,
  'packages/agent-orchestrator/src/take-back/take-back.verb.ts': 3,
  'packages/agent-orchestrator/src/try/try.store.ts': 2,
  'packages/agent-orchestrator/src/try/try.verb.ts': 7,
  'packages/agent-orchestrator/src/wait/release.verb.ts': 5,
  'packages/agent-orchestrator/src/wait/wait.verb.ts': 9,
};
