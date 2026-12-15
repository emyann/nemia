/**
 * What a verb that reads a repository shares, beneath `install.verb.ts` and `catalog.verb.ts`: the work folder one install, update or read
 * is done in (`inWork`), the commit of a repository written into a folder through the git place (`snapshotted`), and the kind of source a
 * URL is (`sourceTypeOf`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Effect } from 'effect';
import type { SkillSourceType, StatusDetails } from 'objects';
import { Invalid } from '../refusal/refusal.ts';
import { PlaceService } from '../place/place.store.ts';

/** Where a GitHub repository's URL begins. */
export const GITHUB = 'https://github.com/';

/**
 * What is done in a work folder of the store, made for it and removed after.
 * @param root The store's root, whose `installing/` folder holds the work folder.
 * @param body What is done, given the work folder's path.
 */
export const inWork = <A, E, R>(root: string, body: (work: string) => Effect.Effect<A, E, R>) => {
  const work = path.join(root, 'installing', randomUUID().slice(0, 8));
  return Effect.acquireUseRelease(
    Effect.sync(() => fs.mkdirSync(work, { recursive: true })),
    () => body(work),
    () => Effect.sync(() => fs.rmSync(work, { recursive: true, force: true })),
  );
};

/**
 * The commit of `url` at `ref` (its default branch where none) written into `into`, or the place's refusal as `Invalid`.
 * @param url The repository's URL.
 * @param ref The ref to fetch, none for the default branch.
 * @param into The folder the commit is written into.
 * @param about The served object the fetch is for, which a refusal names: a skill, or a catalog by its name.
 */
export const snapshotted = Effect.fn('snapshotted')(function* (
  url: string,
  ref: string | null,
  into: string,
  about: { readonly kind: 'Skill' | 'Catalog'; readonly name?: string },
) {
  const details = { ...about, causes: [{ reason: 'FieldValueInvalid', field: 'source' }] } satisfies StatusDetails;
  const outcome = yield* (yield* PlaceService).ask('snapshot', { url, ref, into });
  if ('answer' in outcome) return outcome.answer;
  if ('refused' in outcome) return yield* Effect.fail(new Invalid({ message: outcome.refused, details }));
  return yield* Effect.fail(
    new Invalid({
      message: `${url} was not fetched in time (${outcome.unread.said}): ask again once this machine reaches it.`,
      details,
    }),
  );
});

/**
 * The kind of source `url` is.
 * @param url The repository's URL, or its absolute path.
 */
export const sourceTypeOf = (url: string) => {
  const type: SkillSourceType = url.startsWith(GITHUB) ? 'github' : url.startsWith('/') ? 'local' : 'git';
  return type;
};
