/**
 * What a step's closeout is said as, read from its declared fields alone and never from the step's name: its digest (`digestOf`),
 * proved by apps/web/contracts/closeout-digest.contract.ts, and the two readings of a field and of
 * a name the verifier does not read (`digestFieldOf`, `partTitle`), which the rows of test/closeout-digest.test.ts hold.
 */
import type { DigestField, DigestOf } from '../../contracts/closeout-digest.contract.ts';
import { holdsNothing, type FieldWidget } from 'objects';
import { reasonWords } from './waitLine.ts';

/** Whether a field holds something: given, and not empty. */
const holds = (f: DigestField) => f.given && !f.empty;

/**
 * The digest of a closeout: its lead (the first field that holds a text drawn as prose), a count for each list that holds an item, its
 * choice (the first field that holds a word its schema lists) and the values that are links.
 * @param fields The closeout's declared fields in the schema's order, each as `digestFieldOf` reads it.
 * @param values The values the closeout handed on, each with its link where it is an address.
 */
export const digestOf: DigestOf = (fields, values) => {
  const lead = fields.find((f) => holds(f) && f.widget === 'prose' && f.text !== null);
  const choice = fields.find((f) => holds(f) && f.widget === 'words' && f.text !== null);
  return {
    lead: lead !== undefined && lead.text !== null ? { field: lead.name, text: lead.text } : null,
    counts: fields.filter((f) => holds(f) && f.count !== null && f.count > 0).map((f) => ({ field: f.name, count: f.count ?? 0 })),
    choice: choice !== undefined && choice.text !== null ? { field: choice.name, word: choice.text } : null,
    links: values.filter((v) => v.link !== null).map((v) => ({ name: v.name, link: v.link ?? '' })),
  };
};

/**
 * A declared field as the digest reads it.
 * @param field The field: its name, its widget, whether it was given and its value.
 */
export const digestFieldOf = (field: { name: string; widget: FieldWidget; given: boolean; value: unknown }) =>
  ({
    name: field.name,
    widget: field.widget,
    given: field.given,
    empty: holdsNothing(field.value),
    text: typeof field.value === 'string' ? field.value : null,
    count: Array.isArray(field.value) ? field.value.length : null,
  }) satisfies DigestField;

/**
 * A field's name as a part's title: its words in sentence case, as `workedOut` reads "Worked out".
 * @param name The field's name.
 */
export function partTitle(name: string) {
  const words = reasonWords(name);
  return words.charAt(0).toUpperCase() + words.slice(1);
}
