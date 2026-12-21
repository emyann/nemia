/**
 * A declared field of a step's output, drawn by the part its schema picked once (`widgetOf`, `lib/fieldWidget.ts`), never by its
 * value: the field's part with its props (`fieldNodeOf`, `lib/viewParts.ts`), drawn by the board's registry of the catalog's parts.
 * A shaped field is drawn by what the machinery made of it: its questions, the gate's budgets, and the gate's changes with each
 * definition's diff. A field not given yet is a dash, and one that holds what its part does not take is its JSON.
 */
import { Body } from '@/components/ui/ds';
import type { Question } from '@/lib/api/tries';
import type { FieldWidget } from '@/lib/fieldWidget';
import type { Frozen } from '@/lib/frozen';
import { descriptionOf } from '@/lib/outcome';
import { fieldNodeOf, type ViewBudgets, type ViewChanges } from '@/lib/viewParts';
import { Dash } from '@/components/catalog';
import { ViewNode } from '../../closeout/ViewNode';

/**
 * A declared field under its name, drawn by `widget`: a dash while it is not `given`. `questions` are the ones the closeout parsed of a
 * questions field; `budgets` and `changes` the gate's of a budgets and a changes field, the changes read only and, while the gate is
 * `awaiting`, with nothing answered; `step` is the step the field is of, which those parts name.
 */
export function FieldWidgetView({
  name,
  widget,
  value,
  given,
  schema = null,
  step = name,
  questions = null,
  budgets = null,
  changes = null,
  awaiting = false,
  named = true,
}: {
  name: string;
  widget: FieldWidget;
  value: unknown;
  given: boolean;
  schema?: unknown;
  step?: string;
  questions?: readonly Frozen<Question>[] | null;
  budgets?: ViewBudgets | null;
  changes?: ViewChanges | null;
  awaiting?: boolean;
  named?: boolean;
}) {
  const drawn = given && value !== null && value !== undefined;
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
      {drawn ? (
        <ViewNode
          node={fieldNodeOf(
            { name, widget, value, note: descriptionOf(schema), named },
            { name: step, awaiting, questions, budgets, changes },
          )}
        />
      ) : (
        <Dash />
      )}
    </section>
  );
}
