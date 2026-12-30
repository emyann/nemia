/**
 * The one output of a step that hires an agent: the fields the agent's `output:` declares, then those the step's own adds, each with
 * one owner. Pure: it reads the two declarations `outputOf` already read, and refuses a field both declare.
 */
import type { DeclarerOf, DeclaringStep } from '../../contracts/output-declarer.contract.ts';
import { AGENTS_FOLDER, type OutputOwner, refuse, shapesKept, type StepOutput, type StepView } from '../step/step.ts';
import { viewChecked } from '../view/index.ts';

/** Who declares a field: `agent` with its name and schema file, or `step` with its own. */
const ownerOf = (by: OutputOwner['by'], name: string, output: StepOutput) => ({ by, name, file: output.file });

/**
 * Who declares `field` of what `step` signs off with: as the loader recorded it, else the step itself where it hires no agent; null where
 * that is not known, as on a run frozen before it was recorded.
 * @param step The step, as the loader read it or a run froze it.
 * @param field The field's name.
 * @public tsverify proves it through this export.
 */
export const declarerOf: DeclarerOf = (step, field) => {
  const { output } = step;
  if (output === undefined) return null;
  const { owners } = output;
  if (owners !== undefined) return Object.hasOwn(owners, field) ? (owners[field] ?? null) : null;
  return step.agent === undefined ? { by: 'step', name: step.name, file: output.file } : null;
};

/**
 * Who declares each of `fields`, in their order (`declarerOf`): a field whose declarer is not known is left out.
 * @param step The step, as the loader read it or a run froze it.
 * @param fields The names of the fields asked about.
 */
export const outputOwners = (step: DeclaringStep, fields: readonly string[]) =>
  Object.fromEntries(
    fields.flatMap((field) => {
      const by = declarerOf(step, field);
      return by === null ? [] : [[field, by]];
    }),
  ) satisfies Record<string, OutputOwner>;

/** Where a declarer's `output:` line is, as a refusal names it. */
const declarer = (o: OutputOwner) =>
  o.by === 'agent'
    ? `agent ${o.name} (${AGENTS_FOLDER}/${o.name}.md, \`output: ${o.file}\`)`
    : `step ${o.name} (${o.name}.md, \`output: ${o.file}\`)`;

/**
 * Step `step`'s output, merged from its agent `agent`'s declaration `fromAgent` and its own `own`: the agent's fields first, then the
 * step's, each recorded in `owners`, and the shape of each field either marked (`shapes`). `file` is the step's own `output:` line
 * where it has one, else the agent's, as the step's file is written back. Undefined when neither declares one. Refuses a field both
 * declare, naming it and both declarers: a field has one owner.
 * @param step The step's name, as a refusal names its declarer.
 * @param agent The name of the step's agent, as a refusal names its declarer.
 * @param fromAgent The agent's `output:` declaration, undefined where it declares none.
 * @param own The step's own `output:` declaration, undefined where it declares none.
 * @param views The agent's `view:` and `gateView:` and the step's own, each undefined where it writes none: the step's replaces the
 *   agent's whole, one with no word on the other.
 */
export function mergedOutput(
  step: string,
  agent: string,
  fromAgent: StepOutput | undefined,
  own: StepOutput | undefined,
  views: { agent: Views; step: Views } = { agent: {}, step: {} },
) {
  const declaring = own ?? fromAgent;
  if (!declaring) return undefined;
  const sides = [
    ...(fromAgent ? [{ output: fromAgent, owner: ownerOf('agent', agent, fromAgent) }] : []),
    ...(own ? [{ output: own, owner: ownerOf('step', step, own) }] : []),
  ];
  const owners: Record<string, OutputOwner> = {};
  for (const { output, owner } of sides) {
    for (const field of Object.keys(output.schema.properties)) {
      const first = owners[field];
      if (first)
        refuse({
          reason: 'FieldValueInvalid',
          field: field,
          message: `${step}: \`${field}\` is declared by ${declarer(first)} and by ${declarer(owner)}: a field has one owner. Delete it from one of the two.`,
        });
      owners[field] = owner;
    }
  }
  const schema = {
    ...fromAgent?.schema,
    ...own?.schema,
    type: 'object' as const,
    properties: { ...fromAgent?.schema.properties, ...own?.schema.properties },
    required: [...(fromAgent?.schema.required ?? []), ...(own?.schema.required ?? [])],
    additionalProperties: false as const,
  };
  const merged = { file: declaring.file, schema, owners, ...shapesKept({ ...fromAgent?.shapes, ...own?.shapes }) };
  return withViews(step, merged, viewsMerged(views), 'step');
}

/** The views written of one output: how its closeout reads, and what its gate shows of it. */
type Views = { view?: StepView | undefined; gateView?: StepView | undefined };

/** Each view of a step with an agent: the step's own, else its agent's, one with no word on the other. */
const viewsMerged = ({ agent, step }: { agent: Views; step: Views }) => ({
  view: step.view ?? agent.view,
  gateView: step.gateView ?? agent.gateView,
});

/**
 * `output` with the views its author wrote, each checked against the fields the output declares (`viewChecked`); `output` as it is where
 * there is none. Refuses a view of no declared output: it places fields, and there are none.
 * @param step The step's name, or an agent's file, which a refusal starts with.
 * @param output The output of the step, or of the agent alone, undefined where it declares none.
 * @param views The views its author wrote, each undefined where none.
 * @param owner Whose output it is: a step's, or an agent's alone, whose refusals name another fix.
 */
export function withViews(step: string, output: StepOutput | undefined, views: Views, owner: OutputOwner['by']) {
  let held = output;
  for (const [key, use] of [
    ['view', 'closeout'],
    ['gateView', 'gate'],
  ] as const) {
    const view = views[key];
    if (view === undefined) continue;
    if (held === undefined)
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${step}: \`${key}: ${view.file}\` places the fields of an \`output:\`, and none is declared here. Give it an \`output:\` schema, or delete the line.`,
      });
    viewChecked(step, view, held, use, owner);
    held = { ...held, [key]: view };
  }
  return held;
}
