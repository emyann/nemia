/**
 * The changes a gate lists (`GateChange`): the items of each applying node behind a gated step whose list its producer has signed off,
 * each a yes unless the step's approval declined it (`declined`, the approval of the try the step is on) or it is a definition item
 * that widens access, which stands unanswered until accepted (`accepted`). Read by the Run object's gate (`gateOf`, tries.verb.ts)
 * and by `nemia decide`, and by `nemia approve` to refuse answers that name none or leave a widening item open; the applying node reads
 * its own answers from the same approvals (`answersFor`). What a definition item widens is judged by the machinery beforehand
 * (`judged.verb.ts`) and handed in as a lookup. Pure.
 */
import type { AccessChange, ChangeAction, ChangeKind, ChangeVerb, FieldChange, ProposableKind } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import type { Approval, Run } from '../record/record.ts';
import { hasGate } from '../status/status.ts';
import { approvalOf } from '../wait-point/wait-point.ts';
import { producerOf, type StepSpec } from '../step/step.ts';
import { downstreamOf } from '../workspace/index.ts';
import { changesOf, type ChangeEntry, type ProposalItem } from '../changes/index.ts';

/**
 * One definition a definition item changes, as a gate lists it: its kind, name and verb, and, where the machinery judged the item, what
 * it does to access and the fields it changes against the definition as it stands now (both null where it was not judged, the fields
 * null too where the definition cannot be read).
 */
export type GateObject = {
  kind: ProposableKind;
  name: string;
  verb: ChangeVerb;
  access: AccessChange | null;
  fields: readonly FieldChange[] | null;
};

/**
 * One change listed at a gate: its node, what it acts on and does, its name, a line a person reads, whether it was declined or accepted,
 * and of a definition item the lines it widens access by (null where it was not judged), why it cannot apply (null where it can) and the
 * definitions it changes.
 */
export type GateChange = {
  node: string;
  kind: ChangeKind;
  action: ChangeAction;
  name: string;
  title: string;
  declined: boolean;
  accepted: boolean;
  widenedBy: string[] | null;
  warnings?: string[];
  message: string | null;
  objects: GateObject[];
};

/**
 * What the machinery judged of a definition item, by its node and name: the lines it widens access by, what the approver is
 * told of it, why it cannot apply, and each definition it changes with its fields (`changesDiffed`), none where it cannot apply.
 */
export type Judged = (node: string, name: string) => JudgedItem | undefined;

/** What the machinery judged of one definition item. */
export type JudgedItem = { widenedBy: string[]; warnings: string[]; message: string | null; objects: GateObject[] };

/** No definition item judged. */
export const NOT_JUDGED: Judged = () => undefined;

/**
 * Whether a listed change widens access: a definition item judged to.
 * @param c The change as listed, by what it widens access by.
 */
export const widensOf = (c: Pick<GateChange, 'widenedBy'>) => (c.widenedBy?.length ?? 0) > 0;

/** The first line of `body`, cut to a screenful, or `name` where the body says none. */
const titleOf = (body: string | null, name: string) => {
  const line = (body ?? '').split('\n').find((l) => l.trim() !== '');
  const text = line?.replace(/^#+\s*/, '').trim() ?? '';
  return text === '' ? name : text.length > 140 ? `${text.slice(0, 139)}…` : text;
};

/**
 * Whether a step carries out the changes a gate's approval accepted: a card node with a list.
 * @param step The step.
 */
export const appliesChanges = (step: StepSpec) => step.kind === 'card' && step.forEach !== undefined;

/** The applying nodes that wait on `gate`, directly or through another: the card nodes with a list. */
const applyingBehind = (steps: readonly StepSpec[], gate: string) => {
  const later = downstreamOf(steps, gate);
  return steps.filter((s) => appliesChanges(s) && later.has(s.name));
};

/** The items of the list an applying node reads and the step that signed it off: none where it has no closeout or no list reads. */
const listOf = (node: StepSpec, steps: readonly StepSpec[], closeoutOf: (step: string) => Closeout | { error: string } | undefined) => {
  const [thing = '', field = ''] = (node.forEach ?? '').split('.');
  const producer = producerOf(steps, thing)?.name ?? thing;
  const said = closeoutOf(producer);
  const items = !said || 'error' in said ? [] : changesOf(said.output?.[field], node.formerAction);
  return { producer, items: Array.isArray(items) ? items : [] };
};

/**
 * One item as the gate lists it.
 * @param node The applying node that carries it out.
 * @param item The item, as its step listed it.
 * @param answered Whether an approval declined it or accepted it.
 * @param seen What the machinery judged of a definition item, undefined where it judged none.
 */
export const changeOf = (node: string, item: ChangeEntry, answered: { declined: boolean; accepted: boolean }, seen: ReturnType<Judged>) =>
  ({
    node,
    kind: item.kind,
    action: item.action,
    name: item.name,
    title: item.kind === 'Proposal' ? item.title : titleOf(item.body, item.name),
    ...answered,
    widenedBy: item.kind === 'Proposal' && seen !== undefined ? seen.widenedBy : null,
    ...(item.kind === 'Proposal' && seen !== undefined && seen.warnings.length > 0 && { warnings: seen.warnings }),
    message: item.kind === 'Proposal' ? (seen?.message ?? null) : null,
    objects: item.kind === 'Proposal' ? item.objects.map((o) => objectLine(o, seen?.objects ?? [])) : [],
  }) satisfies GateChange;

/** One object of a definition item as the gate lists it: as the machinery judged it where it did (`judged`), else by its own words. */
const objectLine = (o: ProposalItem['objects'][number], judged: readonly GateObject[]) =>
  judged.find((j) => j.kind === o.kind && j.name === o.metadata.name) ??
  ({
    kind: o.kind,
    name: o.metadata.name,
    verb: o.verb ?? (o.metadata.resourceVersion === undefined ? 'create' : 'update'),
    access: null,
    fields: null,
  } satisfies GateObject);

/**
 * The definition items behind the gates of `run` that still await approval, each with its applying node and the step that signed its
 * list off: what the machinery is asked to judge before anyone answers (`judged.verb.ts`). Pure.
 * @param run The run.
 * @param steps The workflow's steps.
 * @param closeoutOf A step's closeout, an error where it did not read, or undefined where it has none.
 */
export function proposalItemsAwaiting(
  run: Run,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
) {
  const found: { node: string; producer: string; item: ProposalItem }[] = [];
  for (const gated of steps) {
    if (!hasGate(gated, run) || approvalOf(run, gated.name) !== undefined) continue;
    for (const node of applyingBehind(steps, gated.name)) {
      const read = listOf(node, steps, closeoutOf);
      for (const item of read.items)
        if (item.kind === 'Proposal' && !found.some((f) => f.node === node.name && f.item.name === item.name))
          found.push({ node: node.name, producer: read.producer, item });
    }
  }
  return found;
}

/**
 * The changes at `step`'s gate, or undefined for a step with no gate or no applying node behind it whose list is signed off and reads.
 * @param run The run the gate is on.
 * @param step The step whose gate is read.
 * @param steps The workflow's steps.
 * @param closeoutOf A step's closeout, an error where it did not read, or undefined where it has none.
 * @param judged What the machinery judged of each definition item, by node and name; none judged by default.
 */
export function gateChanges(
  run: Run,
  step: StepSpec,
  steps: readonly StepSpec[],
  closeoutOf: (step: string) => Closeout | { error: string } | undefined,
  judged: Judged = NOT_JUDGED,
) {
  if (!hasGate(step, run)) return undefined;
  const declined = approvalOf(run, step.name)?.declined ?? [];
  const accepted = approvalOf(run, step.name)?.accepted ?? [];
  const listed: GateChange[] = [];
  for (const node of applyingBehind(steps, step.name)) {
    for (const item of listOf(node, steps, closeoutOf).items) {
      const named = (d: { node: string; name: string }) => d.node === node.name && d.name === item.name;
      listed.push(
        changeOf(node.name, item, { declined: declined.some(named), accepted: accepted.some(named) }, judged(node.name, item.name)),
      );
    }
  }
  return listed.length ? listed : undefined;
}

/**
 * The changes at every gate of `run` that lists some (`gateChanges`), by its step: what `nemia decide` carries beside its gate lines.
 * @param run The run whose gates are read.
 * @param steps The workflow's steps.
 * @param said A step's closeout, by its name, or undefined where it has none.
 * @param judged What the machinery judged of each definition item, by node and name; none judged by default.
 */
export const gatesChanges = (
  run: Run,
  steps: readonly StepSpec[],
  said: (step: string) => Closeout | { error: string } | undefined,
  judged: Judged = NOT_JUDGED,
) =>
  Object.fromEntries(
    steps.flatMap((s) => {
      const at = gateChanges(run, s, steps, said, judged);
      return at ? [[s.name, at] as const] : [];
    }),
  );

/**
 * The names the approvals of the gates before `node` accepted and declined for it: the union over every gated step it waits behind, of
 * the answers that name it. An approval standing for another try, or none, answers nothing.
 * @param run The run.
 * @param node The applying node.
 * @param steps The workflow's steps.
 */
export const answersFor = (run: Run, node: string, steps: readonly StepSpec[]) => {
  const approvals = steps.filter((s) => hasGate(s, run) && downstreamOf(steps, s.name).has(node)).map((s) => approvalOf(run, s.name));
  const named = (pick: (a: NonNullable<(typeof approvals)[number]>) => { node: string; name: string }[] | undefined) =>
    approvals.flatMap((a) => (a === undefined ? [] : (pick(a) ?? []).filter((d) => d.node === node).map((d) => d.name)));
  return { accepted: named((a) => a.accepted), declined: named((a) => a.declined) };
};

/** What a gate's approval says of who gave it, and of whose decision it was. */
export type GateApprover = Pick<Approval, 'actor' | 'decided'>;

/**
 * Who approved the gate before `node` (`actor`), and whose decision it was where they said (`decided`), as its approval records them:
 * where several stand, the first that names its actor, else the first (one given in-process names none, and is the owner's).
 * @param run The run.
 * @param node The applying node.
 * @param steps The workflow's steps.
 */
export const approverOf = (run: Run, node: string, steps: readonly StepSpec[]) => {
  const given = steps.filter((s) => hasGate(s, run) && downstreamOf(steps, s.name).has(node)).flatMap((s) => approvalOf(run, s.name) ?? []);
  return (given.find((a) => a.actor !== undefined) ?? given[0]) satisfies GateApprover | undefined as GateApprover | undefined;
};
