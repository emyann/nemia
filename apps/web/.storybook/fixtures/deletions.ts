/** The delete of a factory as the api answers it: under way, and over. */
import type { FactoryDeletion } from 'objects';
import { FACTORY } from './proposals';

/** The factory's delete asked, two of its runs still there, one of them held up. */
export const REMOVING = {
  name: FACTORY,
  state: 'removing',
  products: 'keep',
  cancelRuns: true,
  askedAt: '2026-12-31T10:00:00.000Z',
  runs: { removed: 10, left: 2 },
  kept: { files: 398, bytes: 730_000_000 },
  transcripts: { left: 0, folders: [] },
  waiting: [{ run: 'a-page-that-says-what-each-order-weighs-k2p4', why: 'another run waits on it: the-totals-of-a-basket-read-once-z7t1' }],
} satisfies FactoryDeletion;

/** The same with no run left, stopped on a file it cannot remove. */
export const STOPPED = {
  ...REMOVING,
  runs: { removed: 12, left: 0 },
  waiting: [],
  message: "EACCES: permission denied, unlink '/srv/store/runs/the-totals-of-a-basket-read-once-z7t1/artifacts/make/order-totals.png'",
} satisfies FactoryDeletion;

/** The same over: its files kept in the default factory, and transcripts left in the person's own folder. */
export const REMOVED = {
  ...REMOVING,
  state: 'removed',
  runs: { removed: 12, left: 0 },
  kept: { files: 412, bytes: 734_003_200 },
  keptIn: 'default',
  keptLine: `nemia get products -n default --field-selector spec.factory=${FACTORY}`,
  transcripts: { left: 3, folders: ['~/sessions/work-mill'] },
  waiting: [],
} satisfies FactoryDeletion;
