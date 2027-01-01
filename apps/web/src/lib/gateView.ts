/**
 * The view a gate shows, as each place of the board draws it: whole, or cut to the parts a person answers where the place already says the
 * rest (`gateViewOfStep`). Pure.
 */
import { defaultGateViewOf, fieldNodeOf, filesHandedOf, gateDrawnOf, type GateAsks } from 'objects';
import type { View, ViewPart } from 'ui/facts/viewParts';
import type { StepView } from './runView.ts';

/** The parts of a gate's view a person answers, beside the step's questions. */
export const ASKED_BESIDE = ['ChangedFiles', 'Asks', 'Changes', 'Budgets'] as const satisfies readonly ViewPart[];

/** Every part of a gate's view a person answers. */
export const ASKED_PARTS = [...ASKED_BESIDE, 'Questions'] as const satisfies readonly ViewPart[];

/** What approving the gate of `step` acts on, read from the step as it is served. */
const asksOfStep = ({ closeout, gate, stepAsks }: StepView) =>
  ({
    questions: (closeout?.questions ?? []).flatMap(({ field, questions }) => (questions.length > 0 ? [field] : [])),
    asks: [...new Set((stepAsks ?? []).flatMap((ask) => (ask.kind === 'do' ? [ask.field] : [])))],
    files: gate?.files !== undefined && (gate.files.items.length + (gate.files.unasked?.length ?? 0) > 0 || gate.files.message !== null),
    changes: (gate?.changes?.length ?? 0) > 0,
    budgets: gate?.budgets?.from === 'proposed',
  }) satisfies GateAsks;

/**
 * Nemia's default view of the gate of `step`, for a read that left the served one out; with no closeout read, what the gate itself asks.
 */
const defaultOf = (step: StepView) => {
  const { closeout } = step;
  const output = closeout?.output ?? {};
  const read = Object.entries(closeout?.schema ?? {}).map(([name, schema]) => ({
    name,
    schema,
    shape: closeout?.shapes?.[name] ?? null,
    value: output[name],
  }));
  const asked = (closeout?.questions ?? []).map((q) => q.field);
  return defaultGateViewOf(read, {
    fields: read.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) })),
    output,
    handed: filesHandedOf(closeout?.artifacts ?? []),
    asks: asksOfStep(step),
  }) as View;
};

/** `view` with the nodes of `parts` alone and what holds one of them; null where it has none. */
const cutTo = (view: View, parts: readonly ViewPart[]) => {
  const elements = Object.entries(view.elements);
  const drawn = gateDrawnOf(
    view.root,
    elements.map(([key, { type, children }]) => ({
      key,
      children,
      reads: parts.includes(type) ? 'held' : children.length > 0 ? 'none' : 'empty',
      shows: null,
    })),
  );
  if (drawn.length === 0) return null;
  const kept = elements.flatMap(([key, node]) =>
    drawn.includes(key) ? [[key, { ...node, children: node.children.filter((child) => drawn.includes(child)) }] as const] : [],
  );
  return { root: view.root, elements: Object.fromEntries(kept) } satisfies View;
};

/**
 * The view the gate of `step` shows: as the api serves it, or, on a read that left it out, Nemia's default. Null where there is nothing to
 * draw.
 * @param step The gated step, as the run's view has it.
 * @param parts The parts to draw alone, with what holds them; null for the whole view.
 */
export function gateViewOfStep(step: StepView, parts: readonly ViewPart[] | null) {
  const view = (step.closeout?.gateView as View | undefined) ?? defaultOf(step);
  if (parts !== null) return cutTo(view, parts);
  return (view.elements[view.root]?.children.length ?? 0) > 0 ? view : null;
}
