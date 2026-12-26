/**
 * A declared field of a step's output, drawn by the node of the closeout's view that is the field's (`field:<name>`): the part its
 * schema picked once, never its value, as the api served it (`lib/viewParts.ts`), filled from the context's output and drawn by the
 * board's registry of the catalog's parts. A field not given yet is a dash; one the view holds no node of, as on a read that left the
 * view out, is drawn by the node its widget picks, built as the api builds it (objects' `fieldPartOf`).
 */
import { fieldKey, fieldPartOf, type FieldWidget } from 'objects';
import type { View } from '@/lib/viewParts';
import type { ViewContext } from '@/lib/viewContext';
import { Dash } from '@/components/catalog';
import { ViewNode } from '../../closeout/ViewNode';

/** A declared field as a step's part holds it: its name, the widget its schema picks, whether it was given and its value. */
type Field = { name: string; widget: FieldWidget; given: boolean; value: unknown };

/**
 * A declared field, drawn by its node of `view`: a dash while it is not given.
 * @param props.field The field.
 * @param props.view The closeout's view; none on a read that left it out.
 * @param props.context What its part is drawn from.
 */
export function FieldWidgetView({ field, view, context }: { field: Field; view?: View | undefined; context: ViewContext }) {
  const { name, widget, value, given } = field;
  const key = fieldKey(name);
  const asked = context.data.questions(name) === null ? [] : [name];
  const own = { root: key, elements: { [key]: fieldPartOf(widget, { name, schema: null, shape: null, value }, asked) } };
  const drawn = given && value !== null && value !== undefined;
  return (
    <section data-field={name} data-widget={widget} data-given={given || undefined} className="min-w-0 space-y-1">
      {drawn ? <ViewNode view={view?.elements[key] ? view : own} at={key} context={context} /> : <Dash />}
    </section>
  );
}
