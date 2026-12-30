/**
 * The place the program is given as an object (`Place`, `PlaceList`, from `objects`), cluster-scoped, by the name it declares: its `spec`
 * what it says it is for (`PlaceDeclared`), its `status` its origin, builtin, and the factories that use it (`placeUsersOf`), a factory
 * whose record does not read left out. Read only: a place is code Nemia comes with. Its `resourceVersion` moves with any factory's record.
 */
import { Effect } from 'effect';
import { API_VERSION, type Place } from 'objects';
import { listedAt } from '../../factory/door/factories.store.ts';
import { atRevisions, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';
import { NotFound } from '../../refusal/refusal.ts';
import { PlaceService } from '../place.store.ts';
import { placeUsersOf } from './place-users.ts';

/** The place given, as an object stamped by `at`, with the factories of the store `home` that use it. */
const placeGiven = Effect.fn('placeGiven')(function* (home: string, at: AtRevisions) {
  const { name, description } = (yield* PlaceService).declared;
  const listings = yield* listedAt(home);
  return {
    apiVersion: API_VERSION,
    kind: 'Place',
    metadata: { name, creationTimestamp: new Date(0).toISOString(), resourceVersion: at.stamp(undefined, name) },
    spec: { description },
    status: { origin: 'builtin', factories: placeUsersOf(listings.flatMap((f) => ('error' in f ? [] : [f]))) },
  } satisfies Place;
});

/**
 * A page of the places, as a `PlaceList`: the one the program is given.
 * @param home The store's root, whose factories are read.
 * @param query The list's query: its limit, its continue token and its label selectors.
 */
export const placeList = Effect.fn('placeList')(function* (home: string, query: ObjectQuery) {
  const at = yield* atRevisions('Place', home);
  return yield* objectsListed('Place', [yield* placeGiven(home, at)], query, 'place', at.head);
});

/**
 * The place `name`, as a `Place`; `NotFound` where the program is given none of that name.
 * @param home The store's root, whose factories are read.
 * @param name The place's name.
 */
export const placeObject = Effect.fn('placeObject')(function* (home: string, name: string) {
  const place = yield* placeGiven(home, yield* atRevisions('Place', home));
  if (place.metadata.name === name) return place;
  return yield* Effect.fail(
    new NotFound({
      message: `Nemia has no place named ${name}: it has ${place.metadata.name}. Name that one; GET /api/places lists it.`,
      details: { kind: 'Place', name },
    }),
  );
});
