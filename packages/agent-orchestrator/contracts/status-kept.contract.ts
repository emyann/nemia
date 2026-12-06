/**
 * Whether the daemon's pass keeps a run's observed status as it last wrote or compared it, or observes the run again (agent-orchestrator,
 * src/run-status/run-status.ts, `statusKept`). A run whose work has ended for good is frozen: its status record is written once, at the
 * pass that sees it end, and is not built, serialized or compared again while nothing it was observed on moves. What it was observed on
 * is the informer's judgement of it (kept while the run's files in the store, its tasks' journals and its branches' tips hold, so the same
 * judgement means none of them moved), its record in the keyspace at the revision the pass left it at, and the time since, which a
 * backstop bounds for what no write announces (a folder removed by hand). A run still going is observed on every pass, as before. A
 * cache of a pure function: a daemon started again keeps nothing, and observes every run once.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What the pass knows of a run before it builds its observed status. */
export type StatusKeptInputs = {
  /** The record the pass last wrote or compared for the run says it is finished. */
  readonly finished: boolean;
  /** The informer's entry for the run holds the very judgement that record was built on. */
  readonly sameJudgement: boolean;
  /** The keyspace holds the run's status record at the revision the pass left it at. */
  readonly revisionHeld: boolean;
  /** Less time has passed since the run was last observed than the backstop allows. */
  readonly withinBackstop: boolean;
};

/** What the pass does with a run's status: keep it as recorded, or observe the run again. */
export type StatusKeptVerdict = 'keep' | 'observe';

/** Every input of a finished run's record as it was when the pass left it. */
const held = (i: StatusKeptInputs) => i.finished && i.sameJudgement && i.revisionHeld && i.withinBackstop;

const statusKeptSpec = spec<(inputs: StatusKeptInputs) => StatusKeptVerdict>({
  ensures: {
    goingRunObserved: {
      description: 'A run whose last record does not say it is finished is observed on every pass',
      condition: ({ input: [i], output }) => i.finished || output === 'observe',
    },
    judgedAgainObserved: {
      description: 'A finished run the informer judged again (its files, journals or tips moved) is observed again',
      condition: ({ input: [i], output }) => i.sameJudgement || output === 'observe',
    },
    recordMovedObserved: {
      description: 'A finished run whose status record moved or went from the keyspace since the pass left it is observed again',
      condition: ({ input: [i], output }) => i.revisionHeld || output === 'observe',
    },
    backstopObserved: {
      description: 'A finished run kept past the backstop is observed again, for what no write announces',
      condition: ({ input: [i], output }) => i.withinBackstop || output === 'observe',
    },
    finishedKept: {
      description: 'A finished run whose judgement, record and backstop all hold is kept: nothing of it is built, read or compared',
      condition: ({ input: [i], output }) => !held(i) || output === 'keep',
    },
  },
});

/**
 * `statusKept`'s type, which `src/run-status/run-status.ts` takes: whether the pass keeps a run's observed status as recorded, or
 * observes the run again.
 */
export type StatusKept = Implementation<typeof statusKeptSpec>;
