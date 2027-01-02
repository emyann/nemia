/**
 * The scan of what Nemia fills outside the store as a state machine: where the last one stands (`scanPhase`), read afresh from its file
 * and the process table by every verb and never carried, and what an event does to it (`scanMove`), each proved law by law
 * (contracts/scan-machine.contract.ts). `scan.store.ts`, which alone writes the file, asks `scanMove` before each move it writes. The
 * machine's words are the contract's, which this file takes and hands on. `scanDiagram` prints it for the package's README, between
 * `diagram:scan` markers. Pure.
 */
import type { ScanEvent, ScanMoveOf, ScanPhase, ScanPhaseOf } from '../../contracts/scan-machine.contract.ts';

export type { ScanEnd, ScanEvent, ScanFacts, ScanPhase } from '../../contracts/scan-machine.contract.ts';

/** Every event, each with the fact that makes it, as the diagram says it. */
export const SCAN_EVENTS: Readonly<Record<ScanEvent, string>> = {
  start: 'a person starts one',
  stop: 'a person stops it',
  succeed: 'it read every folder it was asked',
  fail: 'it could not go on, or its process ended',
};

/**
 * Where the last scan stands.
 * @param facts What its file and the process table say of it, null where none was ever started.
 * @param mostSilentMs How long a scan may say nothing and still be at work, in milliseconds.
 */
export const scanPhase: ScanPhaseOf = (facts, mostSilentMs) => {
  if (facts === null) return 'None';
  if (facts.end !== null) return facts.end;
  return !facts.isGone && facts.silentMs <= mostSilentMs ? 'Running' : 'Failed';
};

/**
 * What an event does to the scan as it stands.
 * @param phase Where the last scan stands now.
 * @param event What a person asks, or what the scan says of itself.
 */
export const scanMove: ScanMoveOf = (phase, event) => {
  if (event === 'start') return phase === 'Running' ? { kind: 'stays' } : { kind: 'moves', to: 'Running', result: 'Kept' };
  if (phase !== 'Running') return event === 'stop' ? { kind: 'refused', as: 'NotFound' } : { kind: 'stays' };
  if (event === 'succeed') return { kind: 'moves', to: 'Succeeded', result: 'New' };
  return { kind: 'moves', to: event === 'stop' ? 'Stopped' : 'Failed', result: 'Kept' };
};

/** Every phase, in the order the diagram names them. */
export const PHASES: readonly ScanPhase[] = ['None', 'Running', 'Succeeded', 'Stopped', 'Failed'];

/**
 * The scan as a Mermaid state diagram: every move `scanMove` makes, by the fact that makes it.
 * @public
 */
export const scanDiagram = () =>
  [
    'stateDiagram-v2',
    '  [*] --> None',
    ...PHASES.flatMap((from) =>
      (Object.keys(SCAN_EVENTS) as ScanEvent[]).flatMap((event) => {
        const move = scanMove(from, event);
        return move.kind === 'moves' ? [`  ${from} --> ${move.to}: ${SCAN_EVENTS[event]}`] : [];
      }),
    ),
  ].join('\n');
