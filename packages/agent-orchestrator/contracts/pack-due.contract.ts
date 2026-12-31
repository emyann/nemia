/**
 * Whether the journals of settled tasks are packed now, and up to when (agent-orchestrator, src/task-events/packs.ts, `packDue`): the
 * sweep asks it with the task that has been quiet the longest and is not packed, and packs every task quiet since the moment it answers
 * or before. A journal stays whole for `wholeMs` after its last entry. The slack past it is what makes a sweep pack many tasks at once:
 * journals are packed together because they repeat each other, and one packed alone gives back about half as much. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How long a settled task's journal stays whole after its last entry (`wholeMs`), and how much longer the oldest may wait (`slackMs`). */
export type PackHold = { readonly wholeMs: number; readonly slackMs: number };

/** More milliseconds than any clock here says (the year 5138), so that a hold's sum and difference are exact. */
const MOST = 100_000_000_000_000;

/** Whether `ms` is a whole number of milliseconds from 0 that a clock here can say. */
const moment = (ms: number) => Number.isSafeInteger(ms) && ms >= 0 && ms <= MOST;

/** Whether a task quiet since `quietSince` has waited past the hold and its slack. */
const waitedOut = (quietSince: number, now: number, hold: PackHold) => now - quietSince > hold.wholeMs + hold.slackMs;

const packDueSpec = spec<(oldestQuietSince: number | null, now: number, hold: PackHold) => number | null>({
  requires: ({ input: [oldest, now, hold] }) =>
    (oldest === null || moment(oldest)) && moment(now) && moment(hold.wholeMs) && moment(hold.slackMs),
  ensures: {
    nothingWaitsNothingIsPacked: {
      description: 'With no settled task left whole, nothing is packed',
      condition: ({ input: [oldest], output }) => oldest !== null || output === null,
    },
    packedOnceTheOldestWaitedOut: {
      description: 'Journals are packed exactly when the one quiet the longest has waited past the hold and its slack',
      condition: ({ input: [oldest, now, hold], output }) => oldest === null || (output !== null) === waitedOut(oldest, now, hold),
    },
    theHoldIsKept: {
      description: 'What is packed was quiet for the whole hold: the moment answered is exactly that long ago',
      condition: ({ input: [, now, hold], output }) => output === null || now - output === hold.wholeMs,
    },
  },
});

/** `packDue`'s type, which `src/task-events/packs.ts` takes: the moment up to which quiet tasks are packed now, or null for none. */
export type PackDueOf = Implementation<typeof packDueSpec>;
