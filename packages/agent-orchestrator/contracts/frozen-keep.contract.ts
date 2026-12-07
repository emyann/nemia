/**
 * What a run keeps of the frozen store, and when its own copies of before go (agent-orchestrator, src/frozen/frozen-keys.ts). Each
 * folder a run freezes — its workflow's, the carried folder beside it, its dependencies' plugin, its parsed steps (`steps.json`) and
 * each step's rendered agent — is kept
 * once under the digest of its content, `<WF_ROOT>/frozen/<hex>/`, with a record of its own at `/registry/frozen/<hex>`; a run's record
 * names each by its hex and points to each record (`frozenKeysOf`), so the keyspace refuses to delete content a live run names.
 *
 * A run written before the store holds its copies under its own folder, `runs/<id>/{workflow,carried,dependencies,agents}`. The tick
 * converts it (`conversionOf`): its record first, its content copied into the store where the store has none of it, its new fields set
 * and its pointers written; then, once no task of it is at work (`runAtWork`), its own copies moved aside. A record says it is converted
 * by holding `agentFiles` (none rendered is `{}`): a record that does not names no frozen key of its folders, since the keys of their
 * digests may not be live yet; its steps (`stepsFiles`) are kept before any record names them, so every record points to them. The laws
 * speak of the verdict, never of how the store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The prefix of every frozen record's key, the hex of its content after it: `src/frozen/frozen-keys.ts` spells it the same. */
const FROZEN_PREFIX = '/registry/frozen/';

/**
 * The digests a run's record names, as `frozenKeysOf` reads them: its workflow's, its carried folder's, its dependencies' plugin's and
 * its frozen steps' (`stepsFiles`) where it names one, and its steps' rendered agents', none where the record is not converted
 * (`agentFiles` absent).
 */
export type FrozenNamed = {
  readonly workflow: string | undefined;
  readonly carried: string | undefined;
  readonly dependencies: string | undefined;
  readonly steps: string | undefined;
  readonly agents: readonly string[] | undefined;
};

/** Whether `hex` is one of the digests `named` names. */
const namesHex = (named: FrozenNamed, hex: string) =>
  named.workflow === hex ||
  named.carried === hex ||
  named.dependencies === hex ||
  named.steps === hex ||
  (named.agents !== undefined && named.agents.includes(hex));

const frozenKeysSpec = spec<(named: FrozenNamed) => readonly string[]>({
  requires: ({ input: [named] }) =>
    named.workflow !== '' &&
    named.carried !== '' &&
    named.dependencies !== '' &&
    named.steps !== '' &&
    (named.agents ?? []).every((h) => h !== ''),
  ensures: {
    anUnconvertedRecordPointsOnlyToItsSteps: {
      description:
        'A record whose folders are not yet converted points to no frozen key but its steps: the digests of its folders may have no record yet, and its steps are kept before any record names them',
      condition: ({ input: [named], output }) =>
        named.agents === undefined ? output.every((key) => named.steps !== undefined && key === FROZEN_PREFIX + named.steps) : true,
    },
    theWorkflowIsPointedTo: {
      description: "A converted record points to its workflow's content",
      condition: ({ input: [named], output }) =>
        named.agents !== undefined && named.workflow !== undefined ? output.includes(FROZEN_PREFIX + named.workflow) : true,
    },
    theCarriedIsPointedTo: {
      description: "A converted record points to its carried folder's content",
      condition: ({ input: [named], output }) =>
        named.agents !== undefined && named.carried !== undefined ? output.includes(FROZEN_PREFIX + named.carried) : true,
    },
    theDependenciesArePointedTo: {
      description: "A converted record points to its dependencies' plugin",
      condition: ({ input: [named], output }) =>
        named.agents !== undefined && named.dependencies !== undefined ? output.includes(FROZEN_PREFIX + named.dependencies) : true,
    },
    theStepsArePointedTo: {
      description:
        "A record points to its frozen steps' content, converted or not, so the keyspace keeps the steps every reader reads by it",
      condition: ({ input: [named], output }) => (named.steps !== undefined ? output.includes(FROZEN_PREFIX + named.steps) : true),
    },
    everyAgentIsPointedTo: {
      description: "A converted record points to each of its steps' rendered agents",
      condition: ({ input: [named], output }) =>
        named.agents === undefined ? true : named.agents.every((hex) => output.includes(FROZEN_PREFIX + hex)),
    },
    onlyWhatItNames: {
      description: 'Every key a record points to is the frozen record of a digest it names, and no other key',
      condition: ({ input: [named], output }) =>
        output.every((key) => key.startsWith(FROZEN_PREFIX) && namesHex(named, key.slice(FROZEN_PREFIX.length))),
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

/** A task of the engine as the tick read it on this pass: its id, and whether it has settled (succeeded, failed or stopped). */
export type TaskSeen = { readonly id: string; readonly settled: boolean };

const runAtWorkSpec = spec<(run: string, tasks: readonly TaskSeen[]) => boolean>({
  requires: ({ input: [run] }) => run !== '' && !run.endsWith('-'),
  ensures: {
    anUnsettledTaskOfTheRunIsAtWork: {
      description: "A run is at work while any task of it — a step's session or a check, its id the run's then a dash — has not settled",
      condition: ({ input: [run, tasks], output }) =>
        tasks.some((t) => t.id.startsWith(run + '-') && !t.settled) ? output === true : true,
    },
    onlyItsOwnUnsettledTasks: {
      description: "A run is at work only by an unsettled task of its own: a settled one, or another run's, holds nothing",
      condition: ({ input: [run, tasks], output }) => (output ? tasks.some((t) => t.id.startsWith(run + '-') && !t.settled) : true),
    },
  },
});

/** `runAtWork`'s type, which `src/frozen/frozen-keys.ts` takes. */
export type RunAtWork = Implementation<typeof runAtWorkSpec>;

/** One run as the conversion reads it: whether its record is converted, whether its own copies of before are left, and if at work. */
export type RunKept = { readonly converted: boolean; readonly copiesLeft: boolean; readonly atWork: boolean };

/**
 * What the conversion does with a run on this pass: converts its record (`convert`), moves its own copies aside (`aside`), waits for its
 * tasks to settle before it does (`wait`), or nothing, the run being in the store's shape already (`none`).
 */
export type Conversion = 'convert' | 'aside' | 'wait' | 'none';

const conversionSpec = spec<(run: RunKept) => Conversion>({
  ensures: {
    anUnconvertedRecordIsConverted: {
      description: 'A record not yet converted is converted on the pass that finds it, at work or not: its content is copied, never moved',
      condition: ({ input: [run], output }) => (!run.converted ? output === 'convert' : true),
    },
    neverAsideAtWork: {
      description: 'A run with a task at work keeps its own copies where they are: its session was told their paths',
      condition: ({ input: [run], output }) => (run.atWork ? output !== 'aside' : true),
    },
    neverAsideBeforeConverted: {
      description: 'Copies are moved aside only once the record names their content in the store',
      condition: ({ input: [run], output }) => (output === 'aside' ? run.converted : true),
    },
    convertedAndIdleAsides: {
      description: 'A converted run with copies left and nothing at work has them moved aside',
      condition: ({ input: [run], output }) => (run.converted && run.copiesLeft && !run.atWork ? output === 'aside' : true),
    },
    convertedAtWorkWaits: {
      description: 'A converted run with copies left and a task at work waits for it',
      condition: ({ input: [run], output }) => (run.converted && run.copiesLeft && run.atWork ? output === 'wait' : true),
    },
    nothingLeftIsNone: {
      description: 'A converted run with no copies left is left alone: the pass reads nothing more of it',
      condition: ({ input: [run], output }) => (run.converted && !run.copiesLeft ? output === 'none' : true),
    },
  },
});

/** `conversionOf`'s type, which `src/frozen/frozen-keys.ts` takes. */
export type ConversionOf = Implementation<typeof conversionSpec>;
