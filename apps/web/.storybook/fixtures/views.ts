/**
 * The view catalog as the api serves it, cut to a few of its parts and shapes (`viewCatalog`), and two views a form's boxes hold: one that
 * reads (`GOOD_VIEW`) and one that names a part the catalog lacks (`WRONG_VIEW`), with the dry run that refuses it (`refusedView`).
 */
import type { ViewCatalog } from 'objects';
import type { DraftChecked, ViewKey } from '../../src/lib/viewCheck';

/** The props of a part as a JSON Schema: each of `properties` required. */
const propsOf = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const TEXT = { type: 'string' };

/** The catalog, cut: the two that hold others, three that show a value, and two that Nemia alone draws. */
export const viewCatalog: ViewCatalog = {
  parts: [
    { part: 'Stack', said: 'Its children in a column.', written: true, holds: true, props: propsOf({}) },
    { part: 'Group', said: 'Its children in a column, under a title.', written: true, holds: true, props: propsOf({ title: TEXT }) },
    { part: 'Prose', said: 'A text, read as markdown.', written: true, holds: false, props: propsOf({ text: TEXT }) },
    {
      part: 'Count',
      said: 'How many items a list holds, in words.',
      written: true,
      holds: false,
      props: propsOf({ items: { type: 'array', items: {} }, one: TEXT, many: TEXT }),
    },
    { part: 'ChangedFiles', said: 'The files a gate has to accept.', written: true, holds: false, props: propsOf({}) },
    { part: 'Questions', said: 'Questions for a person, each with its options.', written: false, holds: false, props: propsOf({ field: TEXT }) },
    { part: 'Budgets', said: 'The budgets a step proposes.', written: false, holds: false, props: propsOf({}) },
  ],
  shapes: [
    { shape: 'questions', said: 'Questions for a person, each with its options.', part: 'Questions', schema: { type: 'array' } },
    { shape: 'budgets', said: 'The budgets a step proposes for the steps after it.', part: 'Budgets', schema: { type: 'array' } },
  ],
};

/** A view of one element, a part named `type` that places the field `field`, as a person writes it. */
const viewOf = (type: string, field: string) =>
  JSON.stringify({ root: 'root', elements: { root: { type, props: {}, children: [`field:${field}`] } } }, null, 2);

/** A view the catalog takes. */
export const GOOD_VIEW = viewOf('Stack', 'notes');

/** A view that names a part there is none of, and a field its schema lacks. */
export const WRONG_VIEW = viewOf('Column', 'notez');

/**
 * The dry run that refuses a view, as the api answers it.
 * @param key Which view is refused.
 * @param step The step that names it; null for an agent's.
 */
export const refusedView = (key: ViewKey, step: string | null) =>
  ({
    kind: 'refused',
    message: 'The draft is refused.',
    causes: [
      {
        reason: 'FieldValueInvalid',
        field: step === null ? key : `steps[${step}].${key}`,
        message: `The node \`root\` is a \`Column\`, which is no part of the catalog. Write one it has: \`Stack\`, \`Group\`, \`Prose\`, \`Count\`.`,
      },
      {
        reason: 'FieldValueInvalid',
        field: step === null ? key : `steps[${step}].${key}`,
        message: 'The node `root` lists `field:notez`, which its schema does not declare. Correct the name.',
      },
    ],
  }) satisfies DraftChecked as DraftChecked;
