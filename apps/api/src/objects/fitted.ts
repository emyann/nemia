/**
 * A value made to fit the schema the api serves it by, where a writer of an earlier version left a key out: each key the schema asks for
 * and the value lacks is read as null where the schema takes null there, else as an empty list where it takes a list, as a key added to an
 * object since is absent from what was written before it (`fittedTo`). Anything else the schema refuses is not fitted, and the places it
 * refused are said.
 *
 * What the runs' lists are served by: a run's status is recorded by the run controller when it moves, and a finished run's record is
 * never written again, so a record written before a key was added to `Run` lacks it, and the answer would not encode.
 */
import { Cause, Exit, Option, Predicate, type Schema, SchemaParser } from 'effect';
import { type RefusedPlace, refusedIn } from 'objects';

/** A value fitted to a schema, or the places the schema refused it at. */
type Fitted<A> = { readonly fitted: A } | { readonly refused: readonly RefusedPlace[] };

/**
 * `value` with `filler` at `path`, each object and array on the way copied, nothing else of it touched.
 * @param value The value the path is read in.
 * @param path The keys from `value` down to the one filled.
 * @param filler What the key is read as.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type is not inferred
const filledAt = (value: unknown, path: readonly PropertyKey[], filler: null | readonly []): unknown => {
  const [key, ...rest] = path;
  if (key === undefined) return filler;
  if (Array.isArray(value) && typeof key === 'number') return value.map((item, at) => (at === key ? filledAt(item, rest, filler) : item));
  if (Predicate.isObject(value)) return { ...value, [key]: filledAt((value as Record<PropertyKey, unknown>)[key], rest, filler) };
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
 * and an empty list where null is refused, where that encodes; else the places the schema refused.
 * @param schema The schema the value is served by.
 * @param value The value to serve, as a writer of this or an earlier version made it.
 */
export const fittedTo = <A>(schema: Schema.Codec<A, unknown>, value: A) => {
  const first = refusedBy(schema, value);
  if (first.length === 0) return { fitted: value } satisfies Fitted<A> as Fitted<A>;
  if (!first.every((place) => place._tag === 'MissingKey')) return { refused: first } satisfies Fitted<A> as Fitted<A>;
  const nulled = first.reduce<unknown>((at, place) => filledAt(at, place.path, null), value);
  const lacked = new Set(first.map((place) => JSON.stringify(place.path)));
  const noNull = refusedBy(schema, nulled).filter((place) => lacked.has(JSON.stringify(place.path)));
  const filled = noNull.reduce<unknown>((at, place) => filledAt(at, place.path, []), nulled);
  const then = refusedBy(schema, filled);
  return (then.length === 0 ? { fitted: filled as A } : { refused: then }) satisfies Fitted<A> as Fitted<A>;
};
