/**
 * The changes a gate lists (`GateChange`): the items of each applying node behind a gated step whose list its producer has signed off,
 * each a yes unless the step's approval declined it (`declined`, the approval of the try the step is on). Read by the Run object's gate
 * (`gateOf`, tries.verb.ts) and by `nemia decide`, and by `nemia approve` to refuse a decline that names none; the applying node reads
 * its own declines from the same approvals (`declinesFor`). Pure.
 */
import type { ChangeAction, ChangeKind } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import type { Run } from '../record/record.ts';
import { hasGate } from '../status/status.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { producerOf, type StepSpec } from '../step/step.ts';
import { downstreamOf } from '../workspace/workspace.ts';
import { changesOf } from '../changes/index.ts';

/** One change listed at a gate: its node, what it acts on and does, its name, a line a person reads, and whether it was declined. */
export type GateChange = { node: string; kind: ChangeKind; action: ChangeAction; name: string; title: string; declined: boolean };

/** The first line of `body`, cut to a screenful, or `name` where the body says none. */
const titleOf = (body: string | null, name: string) => {
  const line = (body ?? '').split('\n').find((l) => l.trim() !== '');
  const text = line?.replace(/^#+\s*/, '').trim() ?? '';
  return text === '' ? name : text.length > 140 ? `${text.slice(0, 139)}…` : text;
};

/** The applying nodes that wait on `gate`, directly or through another: the card nodes with a list. */
const applyingBehind = (steps: readonly StepSpec[], gate: string) => {
  const later = downstreamOf(steps, gate);
  return steps.filter((s) => s.kind === 'card' && s.forEach !== undefined && later.has(s.name));
};

/**
 * The changes at `step`'s gate, or undefined for a step with no gate or no applying node behind it whose list is signed off and reads.
 * @param run The run the gate is on.
 * @param step The step whose gate is read.
 * @param steps The workflow's steps.
 * @param closeoutOf A step's closeout, an error where it did not read, or undefined where it has none.
 */
export function gateChanges(
  run: Run,
  step: StepSpec,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
) {
  if (!hasGate(step, run)) return undefined;
  const declined = approvalOf(run, step.name)?.declined ?? [];
  const listed: GateChange[] = [];
  for (const node of applyingBehind(steps, step.name)) {
    const [thing = '', field = ''] = (node.forEach ?? '').split('.');
    const said = closeoutOf(producerOf(steps, thing)?.name ?? thing);
    if (!said || 'error' in said) continue;
    const items = changesOf(said.output?.[field], node.formerAction);
    if (!Array.isArray(items)) continue;
    for (const item of items)
      listed.push({
        node: node.name,
        kind: item.kind,
        action: item.action,
        name: item.name,
        title: titleOf(item.body, item.name),
        declined: declined.some((d) => d.node === node.name && d.name === item.name),
      });
  }
  return listed.length ? listed : undefined;
}

/**
 * The changes at every gate of `run` that lists some (`gateChanges`), by its step: what `nemia decide` carries beside its gate lines.
 * @param run The run whose gates are read.
 * @param steps The workflow's steps.
 * @param said A step's closeout, by its name, or undefined where it has none.
 */
export const gatesChanges = (run: Run, steps: readonly StepSpec[], said: (step: string) => Closeout | { error: string } | undefined) =>
  Object.fromEntries(
    steps.flatMap((s) => {
      const at = gateChanges(run, s, steps, said);
      return at ? [[s.name, at] as const] : [];
    }),
  );

/**
 * The names the approvals of the gates before `node` declined for it: the union over every gated step it waits behind, of the declines
 * that name it. An approval standing for another try, or none, declines nothing.
 * @param run The run.
 * @param node The applying node.
 * @param steps The workflow's steps.
 */
export const declinesFor = (run: Run, node: string, steps: readonly StepSpec[]) =>
  steps
    .filter((s) => hasGate(s, run) && downstreamOf(steps, s.name).has(node))
    .flatMap((s) => (approvalOf(run, s.name)?.declined ?? []).filter((d) => d.node === node).map((d) => d.name));
