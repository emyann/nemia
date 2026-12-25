/**
 * A declared field of a step's output, drawn by the node of the closeout's view that is the field's (`field:<name>`): the part its
 * schema picked once, never its value, as the api served it (`lib/viewParts.ts`), filled from `value` and drawn by the board's registry
 * of the catalog's parts. A shaped field is drawn by what the machinery made of it: its questions, the gate's budgets, and the gate's
 * changes with each definition's diff. A field not given yet is a dash; one the view holds no node of, as on a read that left the
 * view out, is drawn by the node its widget picks, built as the api builds it (objects' `fieldPartOf`).
 */
import { fieldKey, fieldPartOf, type FieldWidget } from 'objects';
import { Body } from '@/components/ui/ds';
import type { Question } from '@/lib/api/tries';
import type { Frozen } from '@/lib/frozen';
import type { View, ViewAsks, ViewBudgets, ViewChanges } from '@/lib/viewParts';
import { Dash } from '@/components/catalog';
import { ViewNode } from '../../closeout/ViewNode';

/**
 * A declared field under its name, drawn by its node of `view`: a dash while it is not `given`. `questions` are the ones the
 * closeout parsed of a questions field; `budgets` and `changes` the gate's of a budgets and a changes field, the changes read only
 * and, while the gate is `awaiting`, with nothing answered; `step` is the step the field is of, which those parts name.
 */
export function FieldWidgetView({
  name,
  widget,
  value,
  given,
  view,
  step = name,
  questions = null,
  budgets = null,
  changes = null,
  asks = null,
  awaiting = false,
  named = true,
}: {
  name: string;
  widget: FieldWidget;
  value: unknown;
  given: boolean;
  view?: View;
  step?: string;
  questions?: readonly Frozen<Question>[] | null;
  budgets?: ViewBudgets | null;
  changes?: ViewChanges | null;
  asks?: ViewAsks | null;
  awaiting?: boolean;
  named?: boolean;
}) {
  const drawn = given && value !== null && value !== undefined;
  const made = {
    step,
    awaiting,
    questions: () => questions,
    budgets,
    changes,
    asks,
    files: null,
    output: { [name]: value },
    headed: named,
    drawn: 'part' as const,
  };
  const key = fieldKey(name);
  const own = { root: key, elements: { [key]: fieldPartOf(widget, { name, schema: null, shape: null, value }, questions ? [name] : []) } };
  return (
    <section
      data-field={name}
      data-widget={widget}
      data-given={given || undefined}
      aria-label={named ? name : undefined}
      className="min-w-0 space-y-1"
    >
      {named && (
        <Body size="small" component="h4" colorRole="on-surface-variant" className="font-mono">
          {name}
        </Body>
      )}
      {drawn ? <ViewNode view={view?.elements[key] ? view : own} at={key} made={made} /> : <Dash />}
    </section>
  );
}
