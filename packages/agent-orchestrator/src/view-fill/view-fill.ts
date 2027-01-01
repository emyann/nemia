/**
 * A closeout's view and its gate's, filled (`viewsOf`): the one its step's author wrote, or else Nemia's default, checked and resolved over
 * what the closeout gave. The one filling: a real try (`closeoutIn`, tries.verb.ts) and a preview made before any run
 * (`view-preview/preview.ts`) both call it, so what a preview shows is what a run serves. Pure.
 */
import {
  authoredViewOf,
  defaultGateViewOf,
  defaultViewOf,
  fieldKey,
  fieldNodeOf,
  gateViewOf,
  gateWithAsked,
  gateWrittenOf,
  knownViewOf,
  type FilesHanded,
  type GateAsks,
  type GateFill,
  type ViewField,
} from 'objects';
import type { Asked } from '../question/index.ts';
import type { StepOutput, StepView } from '../step/step.ts';
import { viewServed, withHeld } from '../view/index.ts';

/**
 * The views a closeout serves of the `fields` it gave, each read by its schema and its shape: the closeout's (`viewOf`), and, for a step
 * at a gate, its gate's (`gateViewIn`), which also reads the files the step handed on and shows what approving acts on.
 * @param fields The names of the fields served, in the schema's order.
 * @param declared The schema of each field the step declares.
 * @param output The step's output: its shapes, and the views its author wrote.
 * @param given What the closeout gave of the fields.
 * @param questions The questions read of its question fields.
 * @param at The files the step handed on (`handed`), and what approving its gate acts on (`asks`), null for no gate to show.
 */
export function viewsOf(
  fields: readonly string[],
  declared: Readonly<Record<string, unknown>>,
  output: StepOutput | undefined,
  given: Readonly<Record<string, unknown>>,
  questions: readonly Asked[],
  at: { handed: FilesHanded; asks: GateAsks | null },
) {
  const { handed, asks } = at;
  const asked = questions.map((q) => q.field);
  const read = fields.map((name) => ({ name, schema: declared[name], shape: output?.shapes?.[name] ?? null, value: given[name] }));
  const nodes = read.map((field) => ({ name: field.name, node: fieldNodeOf(field, asked) }));
  const gateView = asks && gateViewIn(output?.gateView, read, { fields: nodes, output: given, handed, asks });
  return { ...viewOf(read, nodes, asked, given, output?.view), ...(gateView !== null && { gateView }) };
}

/** Each declared field with the node Nemia draws it by, or null where it holds nothing. */
type Nodes = readonly { name: string; node: ReturnType<typeof fieldNodeOf> }[];

/** The nodes of `nodes` that Nemia made for the view `spec`: those of the fields it places by name, and writes no node of. */
const pickedIn = (spec: Pick<StepView['spec'], 'elements'>, nodes: Nodes) =>
  nodes.filter(({ name }) => !Object.hasOwn(spec.elements, fieldKey(name)));

/**
 * What the gate shows of a closeout by the view `written` for it; null where nothing it reads is held, the files the step handed on among
 * it. A node whose value turned out not to be what its part takes is left out at serving, and the view is filled again without it, so no
 * heading is left over nothing.
 */
function gateAuthoredIn(written: StepView, fill: GateFill) {
  const spec = gateWrittenOf(knownViewOf(written.spec), fill.fields);
  const picked = pickedIn(spec, fill.fields);
  const filled = gateViewOf(spec, fill);
  const served = filled && viewServed(filled, fill.output, picked);
  if (!filled || !served) return null;
  const kept = Object.entries(filled.elements).filter(([key]) => Object.hasOwn(served.elements, key));
  if (kept.length === Object.keys(filled.elements).length) return served;
  const again = gateViewOf({ root: filled.root, elements: Object.fromEntries(kept) }, { ...fill, fields: [] });
  return again && viewServed(again, fill.output, picked);
}

/**
 * What the gate shows of a closeout: the view its step's author wrote for it, or else Nemia's default, checked and resolved, then what
 * approving acts on and neither shows (`gateWithAsked`), added over what was served, since a node left out there takes all it held with it.
 */
function gateViewIn(written: StepView | undefined, read: readonly ViewField[], fill: GateFill) {
  const authored = written === undefined ? null : gateAuthoredIn(written, fill);
  const served = authored ?? viewServed(defaultGateViewOf(read, fill), fill.output, fill.fields);
  return served && { ...gateWithAsked(served, fill), source: authored === null ? ('default' as const) : ('authored' as const) };
}

/**
 * The view a closeout serves: the one its step's author wrote, or else the default view of what it gave, checked and resolved
 * (`viewServed`); none where it draws nothing. A node of a part this catalog lacks, in a view another version froze, first gives its place
 * to Nemia's own (`knownViewOf`), here and in the gate's.
 */
function viewOf(
  read: readonly ViewField[],
  nodes: Nodes,
  asked: readonly string[],
  given: Readonly<Record<string, unknown>>,
  written: StepView | undefined,
) {
  if (written !== undefined) {
    const spec = knownViewOf(written.spec);
    const authored = viewServed(authoredViewOf(spec, nodes), given, pickedIn(spec, nodes));
    if (authored !== null) return { view: { ...withHeld(authored, nodes), source: 'authored' as const } };
  }
  const view = viewServed(defaultViewOf(read, asked), given, nodes);
  return view === null ? {} : { view: { ...view, source: 'default' as const } };
}
