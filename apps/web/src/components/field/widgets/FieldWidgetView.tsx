/**
 * A declared field of a step's output, drawn by the part its schema picked once (`widgetOf`, `lib/fieldWidget.ts`), never by its
 * value: the field alone as a view (`fieldViewOf`, `lib/closeoutView.ts`), resolved and drawn by the board's registry of the catalog's
 * parts, so a field is drawn here as a closeout's view draws it. A shaped field is drawn by what the machinery made of it: its
 * questions, the gate's budgets, and the gate's changes with each definition's diff. A field not given yet is a dash, and one that
 * holds what its part does not take is its JSON.
 */
import { Body } from '@/components/ui/ds';
import type { Question } from '@/lib/api/tries';
import { fieldViewOf, resolvedViewOf, viewStateOf, type ViewGate } from '@/lib/closeoutView';
import type { FieldWidget } from '@/lib/fieldWidget';
import type { Frozen } from '@/lib/frozen';
import { descriptionOf } from '@/lib/outcome';
import { Dash } from '../../catalog/Values';
import { ViewNode } from '../../closeout/ViewNode';
import { Json } from '../../step/Outcome';

/** What a field is drawn from: its name, its widget, what it holds, its schema, and what the machinery made of it where it is shaped. */
type Given = {
  name: string;
  widget: FieldWidget;
  value: unknown;
  schema: unknown;
  step: string;
  questions: readonly Frozen<Question>[] | null;
  budgets: ViewGate['budgets'];
  changes: ViewGate['changes'];
  awaiting: boolean;
};

/** What a field holds, drawn by the part of its widget; its JSON where the value is not what that part takes. */
function Drawn({ name, widget, value, schema, step, questions, budgets, changes, awaiting }: Given) {
  const asked = questions !== null && questions.length > 0;
  const about = { name: step, awaiting, changes: (changes?.length ?? 0) > 0, budgets: budgets !== null, questions: asked ? [name] : [] };
  const state = viewStateOf({ [name]: value }, [], { questions: asked ? [{ field: name, questions }] : [], gate: { changes, budgets } });
  const { root } = resolvedViewOf(fieldViewOf({ name, widget, value, note: descriptionOf(schema) }, about), state);
  return root === null || root.status === 'error' ? <Json value={value} /> : <ViewNode node={root} />;
}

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
}: Omit<Given, 'schema' | 'step' | 'questions' | 'budgets' | 'changes' | 'awaiting'> &
  Partial<Pick<Given, 'schema' | 'step' | 'questions' | 'budgets' | 'changes' | 'awaiting'>> & { given: boolean; named?: boolean }) {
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
      {given && value !== null && value !== undefined ? (
        <Drawn
          name={name}
          widget={widget}
          value={value}
          schema={schema}
          step={step}
          questions={questions}
          budgets={budgets}
          changes={changes}
          awaiting={awaiting}
        />
      ) : (
        <Dash />
      )}
    </section>
  );
}
