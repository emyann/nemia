/**
 * Whether a reader that mounts asks the api again for a query's answer, as the query's `refetchOnMount`: a page's loader reads an
 * answer just before the page and the frame mount their readers, which take it rather than read it twice.
 */
import type { ReadsOnMount } from '../../../contracts/mount-read.contract.ts';

/** How long, in ms, an answer is taken as it is by a reader that mounts after it was read (`readsOnMount`). */
export const MOUNT_FRESH_MS = 2_000;

/**
 * Whether a mounting reader reads again: an answer marked to be read again, or one read `freshMs` ago or longer. Proved by
 * `contracts/mount-read.contract.ts`.
 * @public tsverify proves it through this export.
 * @param invalidated Whether something marked the answer to be read again.
 * @param ageMs How long ago the answer was read, in ms.
 * @param freshMs How young an answer is taken as it is, in ms.
 */
export const readsOnMount: ReadsOnMount = (invalidated, ageMs, freshMs) => invalidated || ageMs >= freshMs;

/**
 * A query's `refetchOnMount`: read again on a mount unless the answer was read a moment ago (`MOUNT_FRESH_MS`) and nothing marked it.
 * @param query The query as the client holds it.
 */
export const askOnMount = (query: { state: { isInvalidated: boolean; dataUpdatedAt: number } }) =>
  readsOnMount(query.state.isInvalidated, Math.max(0, Date.now() - query.state.dataUpdatedAt), MOUNT_FRESH_MS);
