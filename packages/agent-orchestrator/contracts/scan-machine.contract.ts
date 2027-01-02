/**
 * The scan of what Nemia fills outside the store, as a machine (agent-orchestrator, src/scan/scan-machine.ts): where the last scan stands
 * (`scanPhase`), read afresh from its file by every verb and never carried, and what an event does to it (`scanMove`), which the one
 * store that writes that file asks before each write (src/scan/scan.store.ts).
 *
 * The laws are a person's: one scan runs at a time, a second start answers it; a scan whose process is gone, or that said nothing for
 * too long, has failed, so none is said to run for ever; and the last whole result goes only when a newer whole one takes its place.
 *
 * The machine's words are declared here and taken by the code, so this file reads nothing of `src` and stands before the code does.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a scan that is over ended: it read all it was asked, a person stopped it, or it could not go on. */
export type ScanEnd = 'Succeeded' | 'Stopped' | 'Failed';

/** Where the last scan stands: `None` before any. */
export type ScanPhase = 'None' | 'Running' | ScanEnd;

/** What the scan's file and the process table say of the last scan. */
export type ScanFacts = {
  /** How it ended as its file says it, null where the file says no end. */
  readonly end: ScanEnd | null;
  /** Whether the process that runs it is known to be gone. */
  readonly isGone: boolean;
  /** How long ago it last said it was at work, in milliseconds. */
  readonly silentMs: number;
};

/** What moves a scan: a person starts or stops one; the one that runs ends with its whole result, or fails. */
export type ScanEvent = 'start' | 'stop' | 'succeed' | 'fail';

/**
 * What an event does: the scan moves to a phase, the last whole result replaced by this one's or kept (`result`); nothing, the scan
 * left as it stands; or a refusal, none running to act on.
 */
export type ScanMove =
  | { readonly kind: 'moves'; readonly to: Exclude<ScanPhase, 'None'>; readonly result: 'New' | 'Kept' }
  | { readonly kind: 'stays' }
  | { readonly kind: 'refused'; readonly as: 'NotFound' };

const scanPhaseSpec = spec<(facts: ScanFacts | null, mostSilentMs: number) => ScanPhase>({
  ensures: {
    noneBeforeAny: {
      description: 'None is said exactly where no scan was ever started',
      condition: ({ input: [facts], output }) => (output === 'None') === (facts === null),
    },
    anEndStands: {
      description: 'A scan whose file says how it ended has ended so, whatever became of its process since',
      condition: ({ input: [facts], output }) => facts === null || facts.end === null || output === facts.end,
    },
    runsWhileItsProcessSaysSo: {
      description: 'A scan with no end runs while its process is not known gone and it said it was at work within the time allowed',
      condition: ({ input: [facts, most], output }) =>
        facts === null || facts.end !== null || facts.isGone || !(facts.silentMs <= most) || output === 'Running',
    },
    lostHasFailed: {
      description: 'A scan with no end whose process is gone, or silent past the time allowed, has failed: it died with the daemon',
      condition: ({ input: [facts, most], output }) =>
        facts === null || facts.end !== null || (!facts.isGone && facts.silentMs <= most) || output === 'Failed',
    },
  },
});

/** `scanPhase`'s type, which `src/scan/scan-machine.ts` takes: where the last scan stands. */
export type ScanPhaseOf = Implementation<typeof scanPhaseSpec>;

const scanMoveSpec = spec<(phase: ScanPhase, event: ScanEvent) => ScanMove>({
  ensures: {
    startsWhereNoneRuns: {
      description: 'A start where no scan runs starts one, and the last whole result stays until it ends',
      condition: ({ input: [phase, event], output }) =>
        event !== 'start' || phase === 'Running' || (output.kind === 'moves' && output.to === 'Running' && output.result === 'Kept'),
    },
    oneAtATime: {
      description: 'A start while a scan runs starts nothing: the one running is the answer',
      condition: ({ input: [phase, event], output }) => event !== 'start' || phase !== 'Running' || output.kind === 'stays',
    },
    stopKeepsTheLastResult: {
      description: 'A stop ends the scan that runs, and the last whole result stays',
      condition: ({ input: [phase, event], output }) =>
        event !== 'stop' || phase !== 'Running' || (output.kind === 'moves' && output.to === 'Stopped' && output.result === 'Kept'),
    },
    nothingToStop: {
      description: 'A stop where no scan runs is refused, there being none',
      condition: ({ input: [phase, event], output }) => event !== 'stop' || phase === 'Running' || output.kind === 'refused',
    },
    aWholeResultTakesItsPlace: {
      description: 'The scan that runs, once it read all it was asked, has succeeded and its result is the last whole one',
      condition: ({ input: [phase, event], output }) =>
        event !== 'succeed' || phase !== 'Running' || (output.kind === 'moves' && output.to === 'Succeeded' && output.result === 'New'),
    },
    failureKeepsTheLastResult: {
      description: 'The scan that runs, once it cannot go on, has failed, and the last whole result stays',
      condition: ({ input: [phase, event], output }) =>
        event !== 'fail' || phase !== 'Running' || (output.kind === 'moves' && output.to === 'Failed' && output.result === 'Kept'),
    },
    anEndIsNotOverruled: {
      description: 'What a scan says of itself once it no longer runs, a late result after a stop among it, changes nothing',
      condition: ({ input: [phase, event], output }) =>
        (event !== 'succeed' && event !== 'fail') || phase === 'Running' || output.kind === 'stays',
    },
  },
});

/** `scanMove`'s type, which `src/scan/scan-machine.ts` takes: what an event does to the scan as it stands. */
export type ScanMoveOf = Implementation<typeof scanMoveSpec>;
