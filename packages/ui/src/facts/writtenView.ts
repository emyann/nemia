/**
 * A view as its author writes it, filled for one closeout the way Nemia fills it before it serves one: for a surface that shows a view
 * from the author's own files, with no api to fill it.
 */
import {
  authoredViewOf,
  defaultGateViewOf,
  defaultViewOf,
  fieldNodeOf,
  filesHandedOf,
  gateViewOf,
  gateWithAsked,
  holdsNothing,
  type FieldShape,
} from 'objects';
import type { ViewPlain } from './viewContext.ts';
import type { View } from './viewParts.ts';

/** A view as an author writes it: a field placed by name, `field:<name>` among the children, has no node of its own. */
export type WrittenView = Parameters<typeof authoredViewOf>[0];

/** The schema of a step's output: what each field holds, and the shape its `x-shape` names. */
export type OutputSchema = {
  readonly properties: Readonly<Record<string, Readonly<Record<string, unknown>> & { readonly 'x-shape'?: FieldShape }>>;
};

/** The fields a schema declares, each with its shape and what `output` holds of it, then the names of those that ask a question. */
const declaredOf = (schema: OutputSchema, output: Readonly<Record<string, unknown>>) => {
  const fields = Object.entries(schema.properties).map(([name, said]) => ({
    name,
    schema: said,
    shape: said['x-shape'] ?? null,
    value: output[name],
  }));
  return { fields, asked: fields.filter((field) => field.shape === 'questions').map((field) => field.name) };
};

/**
 * The view, each field it places by name drawn by the part Nemia picks for it, and each field it leaves out added at the end.
 * @param view The view, as its author wrote it; null for the one Nemia makes where none is written.
 * @param schema The schema of the step's output.
 * @param output The closeout's output.
 */
export const writtenViewOf = (view: WrittenView | null, schema: OutputSchema, output: Readonly<Record<string, unknown>>) => {
  const { fields, asked } = declaredOf(schema, output);
  if (view === null) return defaultViewOf(fields, asked) as View;
  return authoredViewOf(
    view,
    fields.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) })),
  ) as View;
};

/**
 * The view of a gate: what its author placed, or Nemia's own where they wrote none or it finds nothing held, then whatever approving acts
 * on that it does not show. A field it leaves out is not added.
 * @param view The gate's view, as its author wrote it; null for Nemia's own.
 * @param schema The schema of the step's output.
 * @param output The closeout's output.
 * @param files The files the step handed on, and those the gate asks a yes for.
 */
export const writtenGateViewOf = (
  view: WrittenView | null,
  schema: OutputSchema,
  output: Readonly<Record<string, unknown>>,
  files: Pick<ViewPlain['data'], 'files' | 'owed'>,
) => {
  const { fields, asked } = declaredOf(schema, output);
  const held = (shape: FieldShape) => fields.filter((field) => field.shape === shape && !holdsNothing(field.value));
  const toDo = (value: unknown) => Array.isArray(value) && value.some((ask: { kind?: unknown }) => ask.kind === 'do');
  const fill = {
    fields: fields.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) })),
    output,
    handed: filesHandedOf(files.files ?? []),
    asks: {
      questions: held('questions').map((field) => field.name),
      asks: held('asks').flatMap((field) => (toDo(field.value) ? [field.name] : [])),
      files: (files.owed ?? null) !== null,
      changes: held('changes').length > 0,
      budgets: held('budgets').length > 0,
    },
  };
  const written = view === null ? null : gateViewOf(view, fill);
  return gateWithAsked(written ?? defaultGateViewOf(fields, fill), fill) as View;
};
