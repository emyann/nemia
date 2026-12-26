/** The runs the sidebar's stories draw: which wait on the person, and in which factory a session is at work. */
import type { OpenRuns } from '@/lib/api/runs';
import { blocked, listed, summary, waitingRun } from '../../test/run.fixture';
import { openRuns } from './proposals';

/** A run of `factory` that waits on the person at its gate. */
export const waits = (id: string, factory: string | null) =>
  waitingRun(summary([['plan', 'awaiting approval']], { id, factory, moving: false, waitingOnYou: ['plan'] }));

/** A run of `factory` whose step `review` is stopped by a check that says `message`, its recommended fix named `fix`. */
export const stopped = (id: string, factory: string | null, message: string, fix: string | null) => {
  const run = summary([['review', 'failed ✗ check (exit 1)']], { id, factory, moving: false, waitingOnYou: ['review'] });
  return waitingRun({ ...run, steps: run.steps.map((step) => blocked(step, message, fix)) });
};

/** A run of `factory` that waited on the person at its gate, their approval sent and not picked up. */
export const sent = (id: string, factory: string | null) => {
  const run = waits(id, factory);
  const pendingAsk = { act: 'approve' as const, at: '2026-11-11T09:00:00.000Z' };
  return { ...run, steps: run.steps.map((step) => ({ ...step, pendingAsk })) };
};

/** A run of `factory` a session of which is at work. */
export const works = (id: string, factory: string | null) => listed(summary([['build', 'running (working)']], { id, factory }));

/** The drawing's runs: three wait in the first factory and one in harbour; a session is at work in the first and in tsverify. */
export const DRAWN_RUNS: OpenRuns = {
  ...openRuns(4),
  counts: { waiting: 4, inFlight: 2, onParts: 0, finished: 0 },
  waiting: [waits('a-1', 'nemia'), waits('a-2', 'nemia'), waits('a-3', 'nemia'), waits('b-1', 'harbour')],
  inFlight: [works('c-1', 'nemia'), works('d-1', 'tsverify')],
  onParts: [],
};
