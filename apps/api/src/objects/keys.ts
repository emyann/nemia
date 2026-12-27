/**
 * The keys a read of one object is narrowed to (`?keys=`), judged by objects' `keyUnknown` against the Schema of the answer: a key it
 * has not refuses the whole call as `Invalid`, naming the keys of the level it stopped at; and the answer cut to them, as a
 * `PartialAnswer`, a key it does not hold under names of their writer's (`keyUnheld`) refused the same way.
 */
import type { Schema } from 'effect';
import { API_VERSION, fieldsNamed, Invalid, keysPicked, keysWith, keyUnheld, keyUnknown, type PartialAnswer } from 'objects';

/** The refusal of `key`, which the answer has not: what the path above it holds. */
const keyRefused = (key: string, { above, takes }: { readonly above: string; readonly takes: readonly string[] }) => {
  const at = above === '' ? 'the answer' : above;
  return new Invalid({
    message: `${key} is no key of this read: ${takes.length ? `${at} holds ${takes.join(', ')}` : `${at} holds no key`}.`,
    details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.keys' }] },
  });
};

/**
 * The keys `keys` names, or undefined where it names none, for a read answered whole; one no answer may hold is thrown as `Invalid`.
 * @param keys The query's `keys`, as it was sent, or undefined where it was not given.
 * @param answer The Schema of the read's whole answer.
 */
export const keysIn = (keys: string | undefined, answer: Schema.Top) => {
  const asked = fieldsNamed(keys ?? '');
  for (const key of asked) {
    const unknown = keyUnknown(answer, key);
    if (unknown !== undefined) throw keyRefused(key, unknown);
  }
  return asked.length === 0 ? undefined : asked;
};

/** Whether `key` is at or under one of `paths`. */
const isUnder = (paths: readonly string[], key: string) => paths.some((path) => `${key}.`.startsWith(`${path}.`));

/**
 * `answer` cut to the keys `asked`, with those of `beside` that name what they are of; a key asked that it does not hold is thrown as
 * `Invalid`, but one the answer says it left out.
 * @param schema The Schema of the read's whole answer.
 * @param answer The answer read whole.
 * @param asked The keys asked (`keysIn`).
 * @param beside The keys that name a row, say where to read on or what was left out, each a dotted path from the answer's root.
 * @param leftOut The paths the answer says it left out, which are answered as left out and not refused.
 */
export const partialOf = (
  schema: Schema.Top,
  answer: object,
  asked: readonly string[],
  beside: readonly string[],
  leftOut: readonly string[] = [],
) => {
  for (const key of asked) {
    const unheld = isUnder(leftOut, key) ? undefined : keyUnheld(schema, answer, key);
    if (unheld !== undefined) throw keyRefused(key, unheld);
  }
  return {
    kind: 'PartialAnswer',
    apiVersion: API_VERSION,
    keys: asked,
    answer: keysPicked(answer, keysWith(asked, beside)),
  } satisfies PartialAnswer;
};
