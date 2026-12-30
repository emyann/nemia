/**
 * The Place: where a run's steps keep their work, served as an object no namespace holds (cluster-scoped), by its name. Its `spec` is what
 * the place says it is for; its `status` its origin, Nemia's own, and the factories that use it, by the rule its description states.
 *
 * Read only: a place is code Nemia ships, so nothing adds, changes or removes one. Plain Schemas of JSON, as every object of this package
 * is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';

/** What a place is: what it is for, in its own words. */
export const PlaceSpec = Schema.Struct({
  description: Schema.String.annotate({ description: 'What the place is for, in one sentence.' }),
}).annotate({ description: 'What the place says of itself: what it is for.' });
export type PlaceSpec = typeof PlaceSpec.Type;

/** What Nemia reads of a place: whose it is, and who uses it. */
export const PlaceStatus = Schema.Struct({
  origin: Schema.Literal('builtin').annotate({ description: 'Where the place is from: builtin, one Nemia comes with.' }),
  factories: Schema.Array(Schema.String).annotate({
    description:
      "The factories that use it, by name: each one with a volume its steps may write, a repository it works on. A factory with no volume, or with read-only ones alone, uses none. Read off each factory's own record, never off its runs.",
  }),
}).annotate({ description: 'What Nemia reads of the place: its origin, and the factories that use it.' });
export type PlaceStatus = typeof PlaceStatus.Type;

/** A place, as an object. */
export const Place = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Place').annotate({
    description: "What the object is: a Place, where a run's steps keep their work.",
  }),
  metadata: ObjectMeta,
  spec: PlaceSpec,
  status: PlaceStatus,
});
export type Place = typeof Place.Type;

/** A page of the places. */
export const PlaceList = listOf('Place', Place);
export type PlaceList = typeof PlaceList.Type;
