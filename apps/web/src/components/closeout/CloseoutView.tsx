/**
 * A step's closeout drawn by a view (`lib/closeoutView.ts`): what its author chose a person reads of it, laid out with the board's own
 * parts. The view is resolved first, off the closeout, and the board draws the tree it is given (`ViewNode`). A step with no view is
 * drawn by the default one, each field that holds something under its title by the part its schema picks. Nothing serves a step's own
 * view yet, so only the stories draw one.
 */
import { defaultViewOf, resolvedViewOf, viewStateOf, type CloseoutViewSpec, type ViewStep } from '@/lib/closeoutView';
import { digestFieldOf, partTitle } from '@/lib/closeoutDigest';
import { descriptionOf } from '@/lib/outcome';
import type { StepView } from '@/lib/runView';
import type { Gave } from './CloseoutReader';
import { Undrawn, ViewFields, ViewNode } from './ViewNode';

/** What the views of a step's closeout read: their state, the step's fields, and what the default view knows of the step. */
function readOf(step: StepView, gave: Gave) {
  const gate = { changes: step.gate?.changes ?? null, budgets: step.gate?.budgets ?? null };
  const asked = (step.closeout?.questions ?? []).filter((q) => q.questions.length > 0);
  const fields = gave.fields.map((f) => ({
    name: f.name,
    widget: f.widget,
    value: f.value,
    given: f.given,
    note: descriptionOf(step.closeout?.schema[f.name]),
    title: partTitle(f.name),
    empty: digestFieldOf(f).empty,
  }));
  const about: ViewStep = {
    name: step.name,
    awaiting: step.gate?.awaiting ?? false,
    changes: (gate.changes?.length ?? 0) > 0,
    budgets: gate.budgets !== null,
    questions: asked.map((q) => q.field),
  };
  return { state: viewStateOf(step.closeout?.output ?? {}, gave.values, { questions: asked, gate }), fields, about };
}

/**
 * The closeout of `step` drawn by `view`, or by the default view where the step has none or its own is no view at all.
 * @param props.step The step whose closeout is read.
 * @param props.gave What the step gave, as its part's model has it.
 * @param props.view The view the step's author wrote, or null for none.
 */
export function CloseoutView({ step, gave, view }: { step: StepView; gave: Gave; view: CloseoutViewSpec | null }) {
  const { state, fields, about } = readOf(step, gave);
  const own = view === null ? null : resolvedViewOf(view, state);
  const held = fields.filter((f) => !f.empty && f.given);
  const root = own?.root ?? resolvedViewOf(defaultViewOf(held, about), state).root;
  return (
    <ViewFields value={{ fields, step: about, state }}>
      <div data-closeout-view={own?.root ? 'own' : 'default'} className="flex min-w-0 flex-col gap-4">
        {own?.refused && <Undrawn>The step's view is not drawn: {own.refused}</Undrawn>}
        {root === null ? <Undrawn>Nothing was given.</Undrawn> : <ViewNode node={root} />}
      </div>
    </ViewFields>
  );
}
