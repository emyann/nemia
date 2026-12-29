/** The title over what a field holds: the one its schema gives it, or its name written by a machine, said to a person. */
import { fieldWords } from 'objects';
import { isObject } from 'effect/Predicate';

/**
 * A field's name as a part's title: its words in sentence case, as `workedOut` reads "Worked out".
 * @param name The field's name.
 */
export function partTitle(name: string) {
  const words = fieldWords(name);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The title each of `fields` is given by its schema (JSON Schema's `title`), by field; one given none, or a blank one, is left out.
 * @param fields The names of the fields.
 * @param schema The schema of each field of a closeout, as it is served.
 */
export const titlesGiven = (fields: readonly string[], schema: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const said = schema[field];
      return isObject(said) && typeof said.title === 'string' && said.title.trim() !== '' ? [[field, said.title] as const] : [];
    }),
  );
