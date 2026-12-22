/**
 * The keys a read of one object is narrowed to (`?keys=`), judged by objects' `keyUnknown` against the Schema of the answer: a key it
 * has not refuses the whole call as `Invalid`, naming the keys of the level it stopped at; and the answer cut to them, as a
 * `PartialAnswer`.
 */
import type { Schema } from 'effect';
import { API_VERSION, fieldsNamed, Invalid, keysPicked, keysWith, keyUnknown, type PartialAnswer } from 'objects';

/**
 * The keys `keys` names, or undefined where it names none, for a read answered whole; one no answer may hold is thrown as `Invalid`.
 * @param keys The query's `keys`, as it was sent, or undefined where it was not given.
 * @param answer The Schema of the read's whole answer.
 */
export const keysIn = (keys: string | undefined, answer: Schema.Top) => {
  const asked = fieldsNamed(keys ?? '');
  for (const key of asked) {
    const unknown = keyUnknown(answer, key);
    if (unknown === undefined) continue;
    const at = unknown.above === '' ? 'the answer' : unknown.above;
    throw new Invalid({
      message: `${key} is no key of this read: ${unknown.takes.length ? `${at} holds ${unknown.takes.join(', ')}` : `${at} holds no key`}.`,
      details: { causes: [{ reason: 'FieldValueNotSupported', field: 'query.keys' }] },
    });
  }
  return asked.length === 0 ? undefined : asked;
};

/**
 * `answer` cut to the keys `asked`, with those of `beside` that name what they are of.
 * @param answer The answer read whole.
 * @param asked The keys asked (`keysIn`).
 * @param beside The keys that name a row, or say where to read on, each a dotted path from the answer's root.
 */
export const partialOf = (answer: object, asked: readonly string[], beside: readonly string[]) =>
  ({
    kind: 'PartialAnswer',
    apiVersion: API_VERSION,
    keys: asked,
    answer: keysPicked(answer, keysWith(asked, beside)),
  }) satisfies PartialAnswer;
