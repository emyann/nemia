/**
 * The most memory a step's try's session held in use (agent-orchestrator, src/out-of-memory/peak.ts, `tryInUsePeakOf`), read off the
 * memory record the runtime carries on each attempt of the session's task (`Attempt.memory.inUsePeakBytes`: the largest of the reads of
 * its cgroup's `memory.current` less its inactive file cache, the kubelet's working set), in the order the attempts ran.
 *
 * Beside the memory peak (`tryPeakOf`, contracts/try-peak.contract.ts), which is the kernel's `memory.peak` and counts file cache the
 * kernel reclaims, this is what a session needed: a person sizes a step's `memoryRequest:` from it. A measure, never a guess: an attempt
 * run under no limit, one a former runtime ran and one whose runner read nothing carry none, and a try none of whose attempts carries
 * one has none, said as null and never as 0. Nemia reads it, shows it, and sets nothing from it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { AttemptMemory } from './out-of-memory.contract.ts';

/** Whether an attempt's record carries the most it held in use. */
const measured = (m: AttemptMemory | undefined): m is AttemptMemory & { inUsePeakBytes: number } =>
  m !== undefined && m.inUsePeakBytes !== undefined;

/** A whole number of bytes, none below zero: what the runtime reads off a cgroup's files. */
const bytes = (n: number) => Number.isInteger(n) && n >= 0;

const tryInUsePeakSpec = spec<(memories: ReadonlyArray<AttemptMemory | undefined>) => number | null>({
  requires: ({ input: [memories] }) => memories.every((m) => m === undefined || m.inUsePeakBytes === undefined || bytes(m.inUsePeakBytes)),
  ensures: {
    nothingMeasuredSaysNone: {
      description: 'A try none of whose attempts carries what it held in use has none',
      condition: ({ input: [memories], output }) => (memories.some(measured) ? true : output === null),
    },
    aMeasureIsSaid: {
      description: 'A try one of whose attempts carries what it held in use has a figure',
      condition: ({ input: [memories], output }) => (memories.some(measured) ? output !== null : true),
    },
    noneAboveIt: {
      description: 'No attempt of the try held more in use than the figure it says',
      condition: ({ input: [memories], output }) =>
        output === null || memories.every((m) => !measured(m) || m.inUsePeakBytes <= output),
    },
    oneAttemptMeasuredIt: {
      description: 'The figure it says is one an attempt of the try recorded',
      condition: ({ input: [memories], output }) => output === null || memories.some((m) => measured(m) && m.inUsePeakBytes === output),
    },
  },
});
/** The function's type, which the code takes: it then imports nothing of tsverify. */
export type TryInUsePeakOf = Implementation<typeof tryInUsePeakSpec>;
