/**
 * Whether a run is still as a release before the frozen store wrote it (`runUnconverted`, proved by
 * `contracts/unconverted-run.contract.ts`): what the first open of a store by this release asks of each run. Pure:
 * `unconverted-runs.store.ts` reads the runs.
 */
import type { RunUnconverted } from '../../contracts/unconverted-run.contract.ts';

/** The folders of a run's own, `runs/<id>/<name>`, that held what it froze, and its factory's home. */
const OWN_COPIES = ['workflow', 'carried', 'dependencies', 'agents', 'home'];

/**
 * Whether the run is still as a release before the frozen store wrote it.
 * @param run The run: the folders directly in its own, and what its record says.
 * @param marked Whether a daemon marked every run of its store converted.
 */
export const runUnconverted: RunUnconverted = (run, marked) =>
  !run.holdsAgents || (!marked && (run.namesOwnHome || run.folders.some((name) => OWN_COPIES.includes(name))));
