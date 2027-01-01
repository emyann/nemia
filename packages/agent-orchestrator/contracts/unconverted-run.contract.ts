/**
 * Which runs of a store are still as a release before the frozen store wrote them (agent-orchestrator, src/keyspace/unconverted-runs.ts).
 * Such a run held its own copies of what it froze under its own folder, `runs/<id>/{workflow,carried,dependencies,agents}`, and of its
 * factory's home under `runs/<id>/home`, its record naming that one by `homeFiles`. Earlier releases moved them into the frozen store as
 * their daemon ran; this release reads none of them, so the first time it opens a store's database it asks each run
 * (`src/keyspace/unconverted-runs.store.ts`) and refuses the store where one is left, naming the release that converts. Once a store is
 * opened its database says so, and no run is asked again.
 *
 * A record kept in the frozen store holds `agentFiles`, `{}` where no step rendered an agent, and points to every digest it names. One
 * without it may name content the store has no record of, and no write of it would be taken, so it is asked of every store: the daemon that
 * marked a store converted never looked at a run that had no folder of its own left.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A run as the check reads it: the names of the folders directly in its own folder, `runs/<id>/`; whether its record names its own copy of
 * its factory's home (`homeFiles`); and whether it holds `agentFiles`.
 */
export type RunSeen = { readonly folders: readonly string[]; readonly namesOwnHome: boolean; readonly holdsAgents: boolean };

/** Whether `name` is a folder of a run's own that the frozen store replaced. */
const isOwnCopy = (name: string) =>
  name === 'workflow' || name === 'carried' || name === 'dependencies' || name === 'agents' || name === 'home';

const runUnconvertedSpec = spec<(run: RunSeen, marked: boolean) => boolean>({
  ensures: {
    aRecordOfBeforeInEveryStore: {
      description: 'A run whose record holds no `agentFiles` is unconverted, in a store marked converted too',
      condition: ({ input: [run], output }) => (!run.holdsAgents ? output === true : true),
    },
    anOwnCopyLeft: {
      description: 'In a store not marked converted, a run with a folder of its own that the frozen store replaced is unconverted',
      condition: ({ input: [run, marked], output }) => (!marked && run.folders.some((name) => isOwnCopy(name)) ? output === true : true),
    },
    anOwnHomeNamed: {
      description:
        'In a store not marked converted, a run whose record names its own copy of its home is unconverted, the copy there or not',
      condition: ({ input: [run, marked], output }) => (!marked && run.namesOwnHome ? output === true : true),
    },
    aMarkedStoreIsTakenAtItsWord: {
      description: 'In a store marked converted, a run whose record holds `agentFiles` is converted, whatever its folder holds since',
      condition: ({ input: [run, marked], output }) => (marked && run.holdsAgents ? output === false : true),
    },
    nothingOfBeforeIsConverted: {
      description:
        'A run whose record holds `agentFiles` and names no home of its own, with none of those folders, is converted, in a store no daemon ever marked too',
      condition: ({ input: [run], output }) =>
        run.holdsAgents && !run.namesOwnHome && !run.folders.some((name) => isOwnCopy(name)) ? output === false : true,
    },
  },
});

/**
 * `runUnconverted`'s type, which `src/keyspace/unconverted-runs.ts` takes: whether the run is still as a release before the frozen store
 * wrote it, `marked` being whether a daemon marked every run of its store converted.
 */
export type RunUnconverted = Implementation<typeof runUnconvertedSpec>;
