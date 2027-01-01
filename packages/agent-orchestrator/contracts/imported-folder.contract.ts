/**
 * What becomes of the folder of old files earlier releases moved aside as they imported them, `imported/` under the store's root
 * (agent-orchestrator, src/store-files/imported.ts): said on the feed once, kept where a person says so, and removed by the disk sweep
 * once its notice is over (`importedFate`). What was announced is a row, so a restart starts no clock again, and a removal is marked on it
 * before the first file goes, so one cut short is finished and said by the next sweep. The laws speak of the answer, never of how the
 * folder is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a sweep sees of the folder: whether it is there, and whether a person asks that it be kept. */
export type ImportedSeen = { readonly there: boolean; readonly kept: boolean };

/** What the store's row holds of the folder: when the feed said it, in milliseconds, and whether its removal has begun. */
export type ImportedAnnounced = { readonly at: number; readonly removing: boolean };

/**
 * What a sweep does with the folder: nothing (`none`); says it on the feed with the date it goes (`announce`); leaves it until then
 * (`wait`); removes it (`remove`); says it removed (`say`); or drops what was announced, since it is kept or a person took it
 * (`forget`).
 */
export type ImportedFate = 'none' | 'announce' | 'wait' | 'remove' | 'say' | 'forget';

/** Whether `n` is a whole number well inside what a double holds exactly, as a time in milliseconds is. */
const aTime = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

const importedFateSpec = spec<(seen: ImportedSeen, announced: ImportedAnnounced | null, now: number, keptFor: number) => ImportedFate>({
  requires: ({ input: [seen, announced, now, keptFor] }) =>
    (!seen.kept || seen.there) && (announced === null || aTime(announced.at)) && aTime(now) && aTime(keptFor) && keptFor > 0,
  ensures: {
    neverRemovedUnannounced: {
      description: 'The folder is never removed before the feed said it',
      condition: ({ input: [, announced], output }) => output !== 'remove' || announced !== null,
    },
    neverRemovedBeforeItsDate: {
      description: 'The folder is never removed before its whole notice has passed since the feed said it',
      condition: ({ input: [, announced, now, keptFor], output }) =>
        output !== 'remove' || announced === null || now - announced.at >= keptFor,
    },
    keptIsNeverRemoved: {
      description: 'A folder a person asks to keep is let be, and what was announced of it is dropped, so its notice starts anew',
      condition: ({ input: [seen, announced], output }) => !seen.kept || output === (announced === null ? 'none' : 'forget'),
    },
    saidFirst: {
      description: 'A folder that is there and was never said is said',
      condition: ({ input: [seen, announced], output }) => !seen.there || seen.kept || announced !== null || output === 'announce',
    },
    saidOnce: {
      description: 'A folder already said is not said again',
      condition: ({ input: [, announced], output }) => output !== 'announce' || announced === null,
    },
    waitsForItsDate: {
      description: 'A folder said waits while its notice runs',
      condition: ({ input: [seen, announced, now, keptFor], output }) =>
        !seen.there || seen.kept || announced === null || now - announced.at >= keptFor || output === 'wait',
    },
    removedOnceItsDateIsPast: {
      description: 'A folder nobody keeps is removed once its notice is over, a removal cut short begun again',
      condition: ({ input: [seen, announced, now, keptFor], output }) =>
        !seen.there || seen.kept || announced === null || now - announced.at < keptFor || output === 'remove',
    },
    goneIsSaid: {
      description: 'A folder the sweep removed is said removed, once its last file is gone',
      condition: ({ input: [seen, announced], output }) => seen.there || announced === null || !announced.removing || output === 'say',
    },
    takenIsForgotten: {
      description: 'A folder a person took away before its date is not said removed: what was announced of it is dropped',
      condition: ({ input: [seen, announced], output }) => seen.there || announced === null || announced.removing || output === 'forget',
    },
    notThereIsNone: {
      description: 'A store with no such folder and nothing announced of one is left alone',
      condition: ({ input: [seen, announced], output }) => seen.there || announced !== null || output === 'none',
    },
  },
});

/** `importedFate`'s type, which `src/store-files/imported.ts` takes. */
export type ImportedFateOf = Implementation<typeof importedFateSpec>;
