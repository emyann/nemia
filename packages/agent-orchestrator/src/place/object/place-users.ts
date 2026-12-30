/**
 * Which factories use the place Nemia comes with (`placeUsersOf`), read off each factory's own volumes. Pure.
 */
import type { PlacedFactory, PlaceUsersOf } from '../../../contracts/place-users.contract.ts';

/** Whether `f` works on a repository: its steps may write one of its volumes. */
const writesOne = (f: PlacedFactory) => f.volumes.some((v) => !v.readOnly);

/**
 * The names of the factories that use the place, in the order given: each one with a volume its steps may write.
 * @param factories Each factory by its name, with whether each of its volumes is only read.
 */
export const placeUsersOf: PlaceUsersOf = (factories) => factories.filter(writesOne).map((f) => f.name);
