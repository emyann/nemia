/**
 * How fresh the machine's copy of a repository is, and what keeps it so: the base branch fetched from its origin (the place's `fetch`,
 * which moves no checkout) where no fetch of it was tried in the last minute. What a caller that lives long keeps of it is `FetchMemo`:
 * each repository's last try, an Effect `Cache`, so reads that come together wait on one fetch and an origin that does not answer is
 * asked at most once a minute, whether the try succeeded or failed; and beside it when a fetch last succeeded. Kept in memory alone: after
 * a restart nothing is known until the first fetch.
 */
import { Cache, Clock, Effect } from 'effect';
import type { RepositoryAt } from 'objects';
import { unansweredWords } from '../place/place.ts';
import { PlaceService } from '../place/place.store.ts';

/** How long a try stands before the next read of the base branch fetches again. */
const TRIED_FOR = '60 seconds';

/** How long a fetch may take before the read answers from the copy as it is, in milliseconds. */
const FETCH_MS = 30_000;

/** The most repositories whose last try is kept. */
const REPOSITORIES = 256;

/** How fresh a repository's copy is, as a read's answer says it. */
export type Freshness = Pick<RepositoryAt, 'fetchedAt' | 'unfetched'>;

/** The base branch of `repo` fetched now, its time kept in `last` where it succeeded: why it could not be, null where nothing failed. */
const tried = Effect.fnUntraced(function* (last: Map<string, string>, repo: string) {
  const outcome = yield* (yield* PlaceService).ask('fetch', { repo }, { deadlineMs: FETCH_MS });
  if (!('answer' in outcome)) return unansweredWords(outcome);
  if (outcome.answer.state === 'unfetched') return outcome.answer.message;
  if (outcome.answer.state === 'fetched') last.set(repo, new Date(yield* Clock.currentTimeMillis).toISOString());
  return null;
});

/**
 * A memory of fetches, holding nothing yet. The place is the reader's, asked for at each read. A fetch once started is not interrupted by
 * the reader that started it going away, since others may wait on it; its deadline bounds it.
 */
export const fetchMemo = Effect.fn('fetchMemo')(function* () {
  const last = new Map<string, string>();
  const tries = yield* Cache.make({
    capacity: REPOSITORIES,
    timeToLive: TRIED_FOR,
    requireServicesAt: 'lookup',
    lookup: (repo: string) => Effect.uninterruptible(tried(last, repo)),
  });
  return { last, tries };
});

/** What `fetchMemo` makes: when each repository was last fetched, and its last try. */
export type FetchMemo = Effect.Success<ReturnType<typeof fetchMemo>>;

/**
 * How fresh the copy of `repo` is, as far as `memo` knows, with nothing fetched.
 * @param memo The caller's memory of fetches, undefined where it keeps none.
 * @param repo The repository's folder.
 */
export const freshnessOf = (memo: FetchMemo | undefined, repo: string) => {
  const fetchedAt = memo?.last.get(repo);
  return (fetchedAt === undefined ? {} : { fetchedAt }) satisfies Freshness;
};

/**
 * The base branch of `repo` fetched, unless `memo` holds a try of the last minute, and how fresh the copy is after.
 * @param memo The caller's memory of fetches; with none, every read fetches.
 * @param repo The repository's folder.
 */
export const freshened = Effect.fnUntraced(function* (memo: FetchMemo | undefined, repo: string) {
  const kept = memo ?? (yield* fetchMemo());
  const failed = yield* Cache.get(kept.tries, repo);
  return { ...freshnessOf(kept, repo), ...(failed === null ? {} : { unfetched: failed }) } satisfies Freshness;
});
