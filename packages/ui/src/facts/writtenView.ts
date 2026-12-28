/**
 * A view as its author writes it, filled for one closeout the way Nemia fills it before it serves one: for a surface that shows a view
 * from the author's own files, with no api to fill it.
 */
import { authoredViewOf, fieldNodeOf, type FieldShape } from 'objects';
import type { View } from './viewParts.ts';

/** A view as an author writes it: a field placed by name, `field:<name>` among the children, has no node of its own. */
export type WrittenView = Parameters<typeof authoredViewOf>[0];

/** The schema of a step's output: what each field holds, and the shape its `x-shape` names. */
export type OutputSchema = {
  readonly properties: Readonly<Record<string, Readonly<Record<string, unknown>> & { readonly 'x-shape'?: FieldShape }>>;
};

/**
 * The view, each field it places by name drawn by the part Nemia picks for it, and each field it leaves out added at the end.
 * @param view The view, as its author wrote it.
 * @param schema The schema of the step's output.
 * @param output The closeout's output.
 */
export const writtenViewOf = (view: WrittenView, schema: OutputSchema, output: Readonly<Record<string, unknown>>) => {
  const fields = Object.entries(schema.properties).map(([name, said]) => ({
    name,
    schema: said,
    shape: said['x-shape'] ?? null,
    value: output[name],
  }));
  const asked = fields.filter((field) => field.shape === 'questions').map((field) => field.name);
  return authoredViewOf(
    view,
    fields.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) })),
  ) as View;
};
