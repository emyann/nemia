/**
 * What becomes of a part of the store (agent-orchestrator, src/disk/storage-fate.ts): `storageFate`, given what the code that removes the
 * part answers of it. `Kept`, where Nemia uses it and nothing removes it; `Leaves`, where a sweep of the daemon removes it, with what it
 * waits for; `Yours`, where nothing will unless a person does. Each fact is asked of the code that removes the part (its retention, the
 * release sweep's rule, `importedFate`, the rows of the strays), so a rule changed there changes what is said here.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ImportedFate } from './imported-folder.contract.ts';
import type { ReleaseStands } from './release-stands.contract.ts';

/**
 * What the code that removes a part answers of it, by which code that is (`clock`):
 *
 * - `None`: no sweep removes it, and Nemia uses it;
 * - `Unknown`: a name Nemia does not know;
 * - `Days`: the retention of its factory, the days of each clock that may hold for it, null for never; `off` where the server keeps
 *   every folder (`WF_KEEP_WORKTREES`);
 * - `Idle`: the sweep that clears the dependencies of a run at rest, `off` the same way;
 * - `Release`: the sweep of releases, and where this one stands for it;
 * - `Imported`: what the sweep does next with the folder of old files, and when the feed said it, null where it has not;
 * - `Stray`: the finding of what no run owns: when the feed said it, and whether it waits for a person; null where none was made.
 */
export type StorageFacts =
  | { readonly clock: 'None' }
  | { readonly clock: 'Unknown' }
  | { readonly clock: 'Days'; readonly days: readonly (number | null)[]; readonly off: boolean }
  | { readonly clock: 'Idle'; readonly off: boolean }
  | { readonly clock: 'Release'; readonly stands: ReleaseStands }
  | { readonly clock: 'Imported'; readonly next: ImportedFate; readonly saidMs: number | null }
  | { readonly clock: 'Stray'; readonly found: { readonly atMs: number; readonly waits: boolean } | null };

/**
 * What a part that leaves waits for: the days of its factory after its run's last activity (`Days`), its run at rest a while (`Idle`), a
 * newer release installed (`Newer`), nothing running on it any more (`Unused`), or the end of its notice (`Notice`).
 */
export type StorageUntil = 'Days' | 'Idle' | 'Newer' | 'Unused' | 'Notice';

/** What becomes of a part, and for one that leaves what it waits for, and when its notice ends, in milliseconds, null until it is said. */
export type StorageFate =
  | { readonly fate: 'Kept' }
  | { readonly fate: 'Yours' }
  | { readonly fate: 'Leaves'; readonly until: Exclude<StorageUntil, 'Notice'> }
  | { readonly fate: 'Leaves'; readonly until: 'Notice'; readonly atMs: number | null };

/** Whether `n` is a whole number well inside what a double holds exactly, as a time in milliseconds is. */
const aTime = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/** Whether the part leaves, waiting for `until`. */
const leaves = (output: StorageFate, until: StorageUntil) => output.fate === 'Leaves' && output.until === until;

/** Whether the part leaves once a notice said at `saidMs` has run `noticeMs`, or has no date where it was not said. */
const leavesOn = (output: StorageFate, saidMs: number | null, noticeMs: number) =>
  output.fate === 'Leaves' && output.until === 'Notice' && output.atMs === (saidMs === null ? null : saidMs + noticeMs);

const storageFateSpec = spec<(facts: StorageFacts, noticeMs: number) => StorageFate>({
  /** The folder of old files is asked of only where it is there, and its sweep says `say` of one that is gone alone. */
  requires: ({ input: [facts, noticeMs] }) =>
    aTime(noticeMs) &&
    (facts.clock !== 'Days' || facts.days.length > 0) &&
    (facts.clock !== 'Imported' || (facts.next !== 'say' && (facts.saidMs === null || aTime(facts.saidMs)))) &&
    (facts.clock !== 'Stray' || facts.found === null || aTime(facts.found.atMs)),
  ensures: {
    whatNemiaUsesIsKept: {
      description: 'What no sweep removes and Nemia uses is kept',
      condition: ({ input: [facts], output }) => facts.clock !== 'None' || output.fate === 'Kept',
    },
    whatNemiaDoesNotKnowIsYours: {
      description: 'A name Nemia does not know is for a person to decide',
      condition: ({ input: [facts], output }) => facts.clock !== 'Unknown' || output.fate === 'Yours',
    },
    neverIsKept: {
      description: 'What its factory keeps for ever, by every clock that may hold for it, is kept',
      condition: ({ input: [facts], output }) =>
        facts.clock !== 'Days' || !facts.days.every((days) => days === null) || output.fate === 'Kept',
    },
    aClockThatRunsIsSaid: {
      description: 'What any clock of its factory may remove is never said to be kept: it leaves after its days',
      condition: ({ input: [facts], output }) =>
        facts.clock !== 'Days' || facts.off || facts.days.every((days) => days === null) || leaves(output, 'Days'),
    },
    aServerThatKeepsRemovesNothing: {
      description: 'Where the server keeps every folder of its runs, none leaves',
      condition: ({ input: [facts], output }) => (facts.clock !== 'Days' && facts.clock !== 'Idle') || !facts.off || output.fate === 'Kept',
    },
    dependenciesLeaveAtRest: {
      description: 'The dependencies installed for a run leave once it has been at rest a while',
      condition: ({ input: [facts], output }) => facts.clock !== 'Idle' || facts.off || leaves(output, 'Idle'),
    },
    theReleaseInUseIsKept: {
      description: 'The release in use is kept',
      condition: ({ input: [facts], output }) => facts.clock !== 'Release' || facts.stands !== 'Current' || output.fate === 'Kept',
    },
    aReleaseKeptToGoBackLeavesForANewerOne: {
      description: 'A release kept only for being among the newest leaves once a newer one is installed',
      condition: ({ input: [facts], output }) => facts.clock !== 'Release' || facts.stands !== 'Newest' || leaves(output, 'Newer'),
    },
    anOlderReleaseLeavesOnceUnused: {
      description: 'An older release leaves once nothing runs on it',
      condition: ({ input: [facts], output }) => facts.clock !== 'Release' || facts.stands !== 'Older' || leaves(output, 'Unused'),
    },
    withNoReleaseInUseNoneLeaves: {
      description: 'Where the store names no release in use, no sweep removes one: each is for a person to decide',
      condition: ({ input: [facts], output }) => facts.clock !== 'Release' || facts.stands !== 'Unpointed' || output.fate === 'Yours',
    },
    oldFilesAPersonKeepsAreYours: {
      description: 'The old files a person asked to keep are theirs to decide',
      condition: ({ input: [facts], output }) =>
        facts.clock !== 'Imported' || (facts.next !== 'none' && facts.next !== 'forget') || output.fate === 'Yours',
    },
    oldFilesLeaveOnTheirDate: {
      description: 'The old files nobody keeps leave at the end of the notice the feed gave, with no date until it is given',
      condition: ({ input: [facts, noticeMs], output }) =>
        facts.clock !== 'Imported' || facts.next === 'none' || facts.next === 'forget' || leavesOn(output, facts.saidMs, noticeMs),
    },
    aStrayThatWaitsIsYours: {
      description: 'What no run owns and waits for a person is theirs to decide',
      condition: ({ input: [facts], output }) =>
        facts.clock !== 'Stray' || facts.found === null || !facts.found.waits || output.fate === 'Yours',
    },
    aStrayLeavesOnItsDate: {
      description: 'What no run owns and waits for nobody leaves at the end of its notice',
      condition: ({ input: [facts, noticeMs], output }) =>
        facts.clock !== 'Stray' || facts.found === null || facts.found.waits || leavesOn(output, facts.found.atMs, noticeMs),
    },
    noFindingPromisesNothing: {
      description: 'What no run owns and no sweep has found yet is not said to leave, nor put to a person',
      condition: ({ input: [facts], output }) => facts.clock !== 'Stray' || facts.found !== null || output.fate === 'Kept',
    },
  },
});

/** `storageFate`'s type, which `src/disk/storage-fate.ts` takes. */
export type StorageFateOf = Implementation<typeof storageFateSpec>;
