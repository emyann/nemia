/** The line of the feed the disk sweep writes of the files it found that no row names, or removed (`strayLine`). Pure. */
import { STORE, upgraded, type StoreLine } from './feed.ts';
import { LINE_WORDS } from './reason.ts';

/**
 * A line the disk sweep writes of the files it found that no row names, or removed: the store's, `note` how many, their size and where,
 * with what comes of them. Built from its own fields.
 * @param reason Whether they were found or removed.
 * @param note The words of what was found or removed.
 * @param at When the sweep did so, an ISO time.
 * @param waits Whether they wait on a person to let them go.
 */
export const strayLine = (reason: 'StrayFilesFound' | 'StrayFilesRemoved', note: string, at: string, waits: boolean) =>
  upgraded({
    at,
    store: STORE,
    word: LINE_WORDS[reason],
    note,
    involved: { kind: 'Store', name: STORE },
    labels: {},
    reason,
    ...(waits ? { waits: 'person' as const } : {}),
  }) as StoreLine;
