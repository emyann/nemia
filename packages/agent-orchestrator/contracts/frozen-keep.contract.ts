/**
 * What a run keeps of the frozen store (agent-orchestrator, src/frozen/frozen-keys.ts). Each folder a run freezes — its workflow's, the
 * carried folder beside it, its dependencies' plugin, its parsed steps (`steps.json`), its factory's home and each step's rendered agent —
 * is kept once under the digest of its content, `<WF_ROOT>/frozen/<hex>/`, with a record of its own at `/registry/frozen/<hex>`; a run's
 * record names each by its hex and points to each record (`frozenKeysOf`), so the keyspace refuses to delete content a live run names. A
 * store that still holds a run written before the frozen store is refused as it is opened (`unconverted-run.contract.ts`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The prefix of every frozen record's key, the hex of its content after it: `src/frozen/frozen-keys.ts` spells it the same. */
const FROZEN_PREFIX = '/registry/frozen/';

/**
 * The digests a run's record names, as `frozenKeysOf` reads them: its workflow's, its carried folder's and its dependencies' plugin's
 * where it names one, its frozen steps' (`stepsFiles`) where it names one, its factory's home's where it froze one (`frozenHome`), and
 * those it names step by step (`agents`, none where no step rendered an agent): each step's rendered agent, and the folders a step the run
 * kept as it froze it holds of its own (`stepFolders`), so the sweep keeps a script while a step that runs it may still be filed.
 */
export type FrozenNamed = {
  readonly workflow: string | undefined;
  readonly carried: string | undefined;
  readonly dependencies: string | undefined;
  readonly steps: string | undefined;
  readonly home: string | undefined;
  readonly agents: readonly string[];
};

/** Whether `key` is the frozen record of one of the digests `named` names. */
const isOfNamed = (named: FrozenNamed, key: string) =>
  (named.workflow !== undefined && key === FROZEN_PREFIX + named.workflow) ||
  (named.carried !== undefined && key === FROZEN_PREFIX + named.carried) ||
  (named.dependencies !== undefined && key === FROZEN_PREFIX + named.dependencies) ||
  (named.steps !== undefined && key === FROZEN_PREFIX + named.steps) ||
  (named.home !== undefined && key === FROZEN_PREFIX + named.home) ||
  named.agents.some((hex) => key === FROZEN_PREFIX + hex);

const frozenKeysSpec = spec<(named: FrozenNamed) => readonly string[]>({
  requires: ({ input: [named] }) =>
    named.workflow !== '' &&
    named.carried !== '' &&
    named.dependencies !== '' &&
    named.steps !== '' &&
    named.home !== '' &&
    named.agents.every((h) => h !== ''),
  ensures: {
    theHomeIsPointedTo: {
      description: "A run's record points to its factory's home kept in the store, so the sweep keeps it while the run stands",
      condition: ({ input: [named], output }) =>
        named.home !== undefined ? output.includes(FROZEN_PREFIX + named.home) : true,
    },
    theWorkflowIsPointedTo: {
      description: "A run's record points to its workflow's content",
      condition: ({ input: [named], output }) =>
        named.workflow !== undefined ? output.includes(FROZEN_PREFIX + named.workflow) : true,
    },
    theCarriedIsPointedTo: {
      description: "A run's record points to its carried folder's content",
      condition: ({ input: [named], output }) =>
        named.carried !== undefined ? output.includes(FROZEN_PREFIX + named.carried) : true,
    },
    theDependenciesArePointedTo: {
      description: "A run's record points to its dependencies' plugin",
      condition: ({ input: [named], output }) =>
        named.dependencies !== undefined ? output.includes(FROZEN_PREFIX + named.dependencies) : true,
    },
    theStepsArePointedTo: {
      description:
        "A run's record points to its frozen steps' content, so the keyspace keeps the steps every reader reads by it",
      condition: ({ input: [named], output }) => (named.steps !== undefined ? output.includes(FROZEN_PREFIX + named.steps) : true),
    },
    everyAgentIsPointedTo: {
      description:
        "A run's record points to each folder it names step by step: a rendered agent, and what a kept step holds of its own",
      condition: ({ input: [named], output }) =>
        named.agents.every((hex) => output.includes(FROZEN_PREFIX + hex)),
    },
    onlyFrozenRecords: {
      description: 'Every key a record points to is a frozen record: no other key',
      condition: ({ output }) => output.every((key) => key.startsWith(FROZEN_PREFIX)),
    },
    onlyWhatItNames: {
      description: 'Every key a record points to is the frozen record of a digest it names',
      condition: ({ input: [named], output }) => output.every((key) => isOfNamed(named, key)),
    },
  },
});

/**
 * `frozenKeysOf`'s type, which `src/frozen/frozen-keys.ts` takes. Design's law `eachKeyOnce` is not here: a key may be named
 * twice where steps
 * share content, and the keyspace points to a key once however often a write names it (`keyspaceWrite` reads `new Set(points)`),
 * so no law asks
 * the list to hold each once.
 */
export type FrozenKeysOf = Implementation<typeof frozenKeysSpec>;
