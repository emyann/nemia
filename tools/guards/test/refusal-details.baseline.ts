/**
 * The refusals the orchestrator builds with no `details` (`refusal-details.test.ts`), by file from the repository's root, each the count of
 * them there: seeded from the tree the day the guard was written. A refusal carries `details` (`packages/agent-orchestrator/CLAUDE.md`,
 * *Refusals*).
 *
 * It only shrinks: the area that gives a file's refusals their `details` lowers or removes its entry in the same commit, and an entry is
 * never added or raised.
 */
export const UNDETAILED: Readonly<Record<string, number>> = {
  'packages/agent-orchestrator/src/cli/flags.ts': 1,
  'packages/agent-orchestrator/src/cli/main.ts': 2,
  'packages/agent-orchestrator/src/command/command.ts': 1,
  'packages/agent-orchestrator/src/command/entry.verb.ts': 2,
  'packages/agent-orchestrator/src/config/config.store.ts': 6,
  'packages/agent-orchestrator/src/daemon/daemon.store.ts': 1,
  'packages/agent-orchestrator/src/daemon/up.verb.ts': 1,
  'packages/agent-orchestrator/src/door/door.store.ts': 2,
  'packages/agent-orchestrator/src/feed/feed.store.ts': 2,
  'packages/agent-orchestrator/src/harness/a2a.store.ts': 1,
  'packages/agent-orchestrator/src/keyspace/import.store.ts': 2,
  'packages/agent-orchestrator/src/keyspace/keyspace.store.ts': 1,
  'packages/agent-orchestrator/src/nemia/keep.verb.ts': 1,
  'packages/agent-orchestrator/src/nemia/nemia.store.ts': 4,
  'packages/agent-orchestrator/src/place/place.store.ts': 1,
  'packages/agent-orchestrator/src/runtime-client.ts': 1,
  'packages/agent-orchestrator/src/series/series.store.ts': 2,
  'packages/agent-orchestrator/src/service/restart.verb.ts': 3,
  'packages/agent-orchestrator/src/service/service.store.ts': 2,
  'packages/agent-orchestrator/src/service/service.verb.ts': 14,
  'packages/agent-orchestrator/src/service/takeover.verb.ts': 5,
  'packages/agent-orchestrator/src/standing/standing.store.ts': 2,
  'packages/agent-orchestrator/src/subscription/subscription.store.ts': 4,
  'packages/agent-orchestrator/src/subscription/subscription.verb.ts': 6,
};
