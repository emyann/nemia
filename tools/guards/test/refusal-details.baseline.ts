/**
 * The refusals the orchestrator builds with no `details` (`refusal-details.test.ts`), by file from the repository's root, each the count of
 * them there: seeded from the tree the day the guard was written. A refusal carries `details` (`packages/agent-orchestrator/CLAUDE.md`,
 * *Refusals*).
 *
 * It only shrinks: the area that gives a file's refusals their `details` lowers or removes its entry in the same commit, and an entry is
 * never added or raised.
 */
export const UNDETAILED: Readonly<Record<string, number>> = {
};
