/**
 * A value made to fit the schema the api serves it by, where a writer of an earlier version left a key out: each key the schema asks
 * for and the value lacks is read as null where the schema takes null there, as a key added to an object since is absent from what
 * was written before it (`fittedTo`). Anything else the schema refuses is not fitted, and the places it refused are said.
 *
 * What the runs' lists are served by: a run's status is recorded by the run controller when it moves, and a finished run's record is
 * never written again, so a record written before a nullable key was added to `Run` lacks it, and the answer would not encode.
 */
import { Cause, Exit, Option, Predicate, type Schema, SchemaParser } from 'effect';
import { type RefusedPlace, refusedIn } from 'objects';

/** A value fitted to a schema, or the places the schema refused it at. */
export type Fitted<A> = { readonly fitted: A } | { readonly refused: readonly RefusedPlace[] };

/**
 * `value` with null at `path`, each object and array on the way copied, nothing else of it touched.
 * @param value The value the path is read in.
 * @param path The keys from `value` down to the one set to null.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type is not inferred
const nulledAt = (value: unknown, path: readonly PropertyKey[]): unknown => {
  const [key, ...rest] = path;
  if (key === undefined) return null;
  if (Array.isArray(value) && typeof key === 'number') return value.map((item, at) => (at === key ? nulledAt(item, rest) : item));
  if (Predicate.isObject(value)) return { ...value, [key]: nulledAt((value as Record<PropertyKey, unknown>)[key], rest) };
  return value;
};

/**
 * Where encoding `value` by `schema` was refused, none where it encodes.
 * @param schema The schema the value is served by.
 * @param value The value served.
 */
const refusedBy = (schema: Schema.Codec<unknown, unknown>, value: unknown) => {
  const exit = SchemaParser.encodeUnknownExit(schema)(value, { errors: 'all' });
  if (Exit.isSuccess(exit)) return [];
  const issue = Option.getOrUndefined(Cause.findErrorOption(exit.cause));
  return issue === undefined ? [] : refusedIn(issue);
};

/**
 * `value` as `schema` serves it: itself where it encodes; else, where every refusal is a key it lacks, the value with each of them null,
 * where that encodes; else the places the schema refused.
 * @param schema The schema the value is served by.
 * @param value The value to serve, as a writer of this or an earlier version made it.
 */
export const fittedTo = <A>(schema: Schema.Codec<A, unknown>, value: A) => {
  const first = refusedBy(schema, value);
  if (first.length === 0) return { fitted: value } satisfies Fitted<A> as Fitted<A>;
  if (!first.every((place) => place._tag === 'MissingKey')) return { refused: first } satisfies Fitted<A> as Fitted<A>;
  const filled = first.reduce<unknown>((at, place) => nulledAt(at, place.path), value);
  const then = refusedBy(schema, filled);
  return (then.length === 0 ? { fitted: filled as A } : { refused: then }) satisfies Fitted<A> as Fitted<A>;
};
