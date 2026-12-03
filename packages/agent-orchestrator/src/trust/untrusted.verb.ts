/**
 * Which places of a factory a harness does not trust now (`untrustedPlaces`), read fresh off the place and the harness's own file, apart
 * from the trust's verbs (`trust.verb.ts`) so a verb that only reads it — the needs' sweep, a fix — imports no command.
 */
import { workedOn } from '../factory/factory.ts';
import { Effect } from 'effect';
import { folderTrust } from '../runtime-client.ts';
import type { FactoryListing } from '../factory/factory.ts';
import { HARNESSES } from '../harness/harness.ts';
import { harnessFolderFor } from '../factory/harness-folder/harness-folder.ts';
import { PlaceService, type Place } from '../place/place.store.ts';
import { unansweredWords } from '../place/place.ts';

/** How many places are asked of at once. */
const AT_ONCE = 4;

/**
 * The repository `dir` is in as `place` answers it, undefined for a folder in none; or why it was not answered.
 * @param place The place asked for the repository's root.
 * @param dir The folder whose repository is asked.
 */
export const rootOf = (place: Place, dir: string) =>
  Effect.map(place.ask('root', { dir }), (outcome) =>
    'answer' in outcome ? { root: outcome.answer.root ?? undefined } : { unasked: unansweredWords(outcome) },
  ) satisfies Effect.Effect<{ readonly root: string | undefined } | { readonly unasked: string }> as Effect.Effect<
    { readonly root: string | undefined } | { readonly unasked: string }
  >;

/** The harnesses' trusts of `dir` that are not given now, one a harness's folder. */
function lacking(factory: string, dir: string, root: string | undefined, home: string) {
  const seen = new Set<string>();
  return HARNESSES.flatMap((harness) => {
    const trust = folderTrust(harness, dir, undefined, root, harnessFolderFor(home, factory, harness));
    if (!trust || trust.trusted || seen.has(`${trust.harness}\n${trust.folder}`)) return [];
    seen.add(`${trust.harness}\n${trust.folder}`);
    return [{ factory, place: dir, harness: trust.harness, folder: trust.folder, withheld: trust.grants, never: trust.never }];
  });
}

/**
 * The places of `factories` that a harness does not trust now, read fresh off the place and the harness's own file: nothing is kept
 * of an earlier read. A factory that does not read has no place, and a place whose repository was not answered is left out — not
 * known is never said as not trusted. Each is read in the harness folder its factory's sessions run under (`harnessFolderFor`).
 * @param factories The factories, as listed.
 * @param home The store's root, where each factory's harness folder is.
 */
export const untrustedPlaces = Effect.fn('untrustedPlaces')(function* (factories: readonly FactoryListing[], home: string) {
  const place = yield* PlaceService;
  const places = factories.flatMap((f) => ('error' in f ? [] : workedOn(f).map((dir) => ({ factory: f.name, dir }))));
  const read = yield* Effect.forEach(
    places,
    ({ factory, dir }) => Effect.map(rootOf(place, dir), (rooted) => ('unasked' in rooted ? [] : lacking(factory, dir, rooted.root, home))),
    { concurrency: AT_ONCE },
  );
  return read.flat();
});
