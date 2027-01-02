/**
 * What the Storage page draws of the scan of what is beside the store (`scanShown`, apps/web, src/lib/storageScan.ts), from where the last
 * scan stands and whether a whole one was ever read: what was found or a block in its place, the one press there is, and what is said of a
 * scan that runs or did not end whole.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ScanPhaseWord } from 'objects';

/** What the page draws of the scan. */
export type ScanShown = {
  /** What stands beside the store: what the last whole scan found, or a block that says it is not scanned. */
  readonly draws: 'Result' | 'Block';
  /** The press: the first scan, which is the page's one filled action, another one, or the stop of the one that runs. */
  readonly press: 'Scan' | 'ScanAgain' | 'Stop';
  /** What is said of the last scan: that it runs, or why what is shown is not its own. */
  readonly says: 'Nothing' | 'Running' | 'Stopped' | 'Failed';
};

const scanShownSpec = spec<(phase: ScanPhaseWord, hasResult: boolean) => ScanShown>({
  ensures: {
    theLastResultStays: {
      description: 'What the last whole scan found is drawn wherever there is one, whatever became of the scans after it, and only there',
      condition: ({ input: [, hasResult], output }) => (output.draws === 'Result') === hasResult,
    },
    onlyWhatRunsIsStopped: {
      description: 'Stop is offered exactly while a scan runs, and no second scan is offered then',
      condition: ({ input: [phase], output }) => (output.press === 'Stop') === (phase === 'Running'),
    },
    theFirstScanIsTheFilledOne: {
      description: 'The filled Scan is offered exactly where none runs and nothing was ever found',
      condition: ({ input: [phase, hasResult], output }) => (output.press === 'Scan') === (phase !== 'Running' && !hasResult),
    },
    whatIsNotWholeIsSaid: {
      description: 'A scan that runs, was stopped or failed is said so',
      condition: ({ input: [phase], output }) =>
        (phase !== 'Running' && phase !== 'Stopped' && phase !== 'Failed') || output.says === phase,
    },
    nothingElseIsSaid: {
      description: 'Where no scan was started, or the last one ended whole, nothing is said of one',
      condition: ({ input: [phase], output }) => (phase !== 'None' && phase !== 'Succeeded') || output.says === 'Nothing',
    },
  },
});

/** `scanShown`'s type, which src/lib/storageScan.ts takes. */
export type ScanShownOf = Implementation<typeof scanShownSpec>;
