/**
 * The changes an applying node behind a gated step will carry out, at its gate: the rows the api says (`step.gate.changes`, objects'
 * `StepGate`), each a yes (checked) until the person unchecks it, and what an approval sends of the unchecked (`declinedOf`). Once the
 * step is approved, the rows say what the approval declined, read only. Nothing moves: a choice changes in place.
 */
import type { StepView } from '../../lib/runView';
import type { Frozen } from '../../lib/frozen';
import { fieldLines, type FieldChange } from 'objects';
import { Body, Checkbox, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from '@/components/ui/ds';
import { ObjectChip, WidensMark } from '@/components/look';
import { emptyWords, FieldDiff } from './FieldDiff';

/** The changes at a gate, each by its node, kind, action and name, with a title and whether the approval declined it. */
export type GateChanges = NonNullable<NonNullable<StepView['gate']>['changes']>;
/** What a person unchecked, by `<node>/<name>`. */
export type Unchecked = ReadonlySet<string>;

/** No change unchecked: every change a yes. */
const NONE: Unchecked = new Set<string>();

/** The key of a change among the rows: its node and its name. */
const keyOf = (c: { node: string; name: string }) => `${c.node}/${c.name}`;

/**
 * What an approval sends of the person's choices: each unchecked change by its node and name, in the gate's order; none where nothing is
 * unchecked, so every change stands as a yes.
 * @param changes The changes the gate lists, none where it lists none.
 * @param unchecked The changes the person unchecked.
 */
export const declinedOf = (changes: Frozen<GateChanges> | null | undefined, unchecked: Unchecked) =>
  (changes ?? []).filter((c) => unchecked.has(keyOf(c))).map(({ node, name }) => ({ node, name }));

/** Whether a change widens access: a definition item the machinery judged so. Such a row starts unanswered and takes a Yes or a No. */
const widens = (c: { widenedBy: readonly string[] | null }) => (c.widenedBy?.length ?? 0) > 0;

/**
 * What an approval sends of the changes the person accepted: each widening change said yes to, by its node and name, in the gate's order.
 * @param changes The changes the gate lists, none where it lists none.
 * @param accepted The widening changes the person said yes to.
 */
export const acceptedOf = (changes: Frozen<GateChanges> | null | undefined, accepted: Unchecked) =>
  (changes ?? []).filter((c) => widens(c) && accepted.has(keyOf(c))).map(({ node, name }) => ({ node, name }));

/**
 * The widening changes the person has neither accepted nor declined: while any is left, Approve waits.
 * @param changes The changes the gate lists, none where it lists none.
 * @param unchecked The changes declined.
 * @param accepted The widening changes accepted.
 */
export const unansweredOf = (changes: Frozen<GateChanges> | null | undefined, unchecked: Unchecked, accepted: Unchecked) =>
  (changes ?? []).filter((c) => widens(c) && !accepted.has(keyOf(c)) && !unchecked.has(keyOf(c))).map(keyOf);

/** One change's words: its action, title and key, the mark where it widens access. */
function ChangeWords({ c, wide }: { c: Frozen<GateChanges>[number]; wide: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="font-medium">{c.kind === 'Proposal' ? 'change' : c.action}</span>
      <span className="max-w-full min-w-0 truncate" title={c.title}>
        {c.title}
      </span>
      <span className="max-w-full min-w-0 truncate font-mono text-on-surface-variant" title={keyOf(c)}>
        {keyOf(c)}
      </span>
      {wide && <WidensMark phase="waiting" />}
    </span>
  );
}

/** The lines `fields` add and remove together, as the object's chip counts them. */
const countsOf = (fields: readonly FieldChange[]) =>
  fields.reduce(
    (sum, field) => {
      const counted = fieldLines(field);
      return { added: sum.added + counted.added, removed: sum.removed + counted.removed };
    },
    { added: 0, removed: 0 },
  );

/**
 * One definition a change touches: its chip as a fold over each field's diff, where the gate was served them; its verb, kind and name
 * on one line where it was not (an approved gate, a change that cannot apply).
 */
function ChangeObject({ o }: { o: Frozen<GateChanges>[number]['objects'][number] }) {
  if (o.fields === null)
    return (
      <span className="block max-w-full truncate" title={`${o.verb} ${o.kind} ${o.name}`}>
        {o.verb} {o.kind} {o.name}
      </span>
    );
  return (
    <div data-change-object={`${o.kind}/${o.name}`} className="min-w-0">
      <Disclosure defaultExpanded={o.access === 'widens'}>
        <DisclosureTrigger className="min-h-9">
          <ObjectChip
            kind={o.kind}
            name={o.name}
            phase="waiting"
            verb={o.verb}
            access={o.access ?? 'same'}
            counts={o.verb === 'update' ? countsOf(o.fields) : undefined}
          />
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          <div className="border border-t-0 border-outline-variant text-on-surface">
            {o.fields.length === 0 ? (
              <Body size="small" colorRole="on-surface-variant" component="p" className="border-t border-outline-variant px-3 py-2">
                {emptyWords(o.verb)}
              </Body>
            ) : (
              o.fields.map((field) => <FieldDiff key={field.path} field={field} />)
            )}
          </div>
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

/** What a definition change does: its objects, each with its diff, the lines it widens access by and why it cannot apply. */
function ChangeDetail({ c }: { c: Frozen<GateChanges>[number] }) {
  return (
    <div className="min-w-0 space-y-0.5 pl-6 text-on-surface-variant" data-change-detail>
      {c.objects.map((o) => (
        <ChangeObject key={`${o.kind}/${o.name}`} o={o} />
      ))}
      {(c.widenedBy ?? []).map((line) => (
        <span key={line} className="block max-w-full break-words">
          widens: {line}
        </span>
      ))}
      {c.message !== null && <span className="block max-w-full break-words">cannot apply as it stands: {c.message}</span>}
    </div>
  );
}

/** A row read only, once the step is approved: what the approval left, a declined one struck through. */
function ChangeRead({ c, yes }: { c: Frozen<GateChanges>[number]; yes: boolean }) {
  return (
    <Body size="medium" component="div" className={yes ? '' : 'text-on-surface-variant'}>
      <span className={yes ? '' : 'line-through'}>
        <ChangeWords c={c} wide={widens(c)} />
      </span>
      {!yes && <span className="ml-2">declined</span>}
    </Body>
  );
}

/** A widening row: its words and a Yes and a No, neither chosen at first. */
function ChangeAnswer({
  c,
  yes,
  no,
  answered,
  onAnswer,
}: {
  c: Frozen<GateChanges>[number];
  yes: boolean;
  no: boolean;
  answered: boolean;
  onAnswer: (yes: boolean | null) => void;
}) {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1" data-unanswered={answered ? undefined : ''}>
      <ChangeWords c={c} wide />
      <Checkbox isSelected={yes} onChange={(next) => onAnswer(next ? true : null)}>
        Yes
      </Checkbox>
      <Checkbox isSelected={no} onChange={(next) => onAnswer(next ? false : null)}>
        No
      </Checkbox>
    </span>
  );
}

/**
 * The rows of a gate's changes: a checkbox each while the step awaits its approval (`onUnchecked` given), the action and the change's title
 * beside it, wrapping where narrow; read only once approved, a declined one said so, and read only with nothing answered where a
 * closeout's view shows them while the gate waits (`proposed`).
 */
export function GateChangeRows({
  step,
  changes,
  unchecked = NONE,
  onUnchecked,
  accepted = NONE,
  onAccepted,
  proposed = false,
}: {
  step: string;
  changes: Frozen<GateChanges>;
  unchecked?: Unchecked;
  onUnchecked?: (next: Unchecked) => void;
  accepted?: Unchecked;
  onAccepted?: (next: Unchecked) => void;
  proposed?: boolean;
}) {
  const answer = (key: string, yes: boolean | null) => {
    const no = new Set(unchecked);
    const accept = new Set(accepted);
    no.delete(key);
    accept.delete(key);
    if (yes === true) accept.add(key);
    else if (yes === false) no.add(key);
    onUnchecked?.(no);
    onAccepted?.(accept);
  };
  const toggle = (key: string, yes: boolean) => {
    const next = new Set(unchecked);
    if (yes) next.delete(key);
    else next.add(key);
    onUnchecked?.(next);
  };
  const open = onUnchecked !== undefined;
  return (
    <section
      aria-label={`The changes behind ${step}'s gate`}
      data-gate-changes={open || proposed ? 'proposed' : 'approved'}
      className="space-y-2 border border-outline-variant p-3"
    >
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {open
          ? changes.some(widens)
            ? 'Uncheck what you decline. Answer what widens access.'
            : 'Changes to make once you approve. Uncheck any you decline.'
          : proposed
            ? 'The changes the step proposes'
            : 'The changes the approval left'}
      </Label>
      <ul className="space-y-1">
        {changes.map((c) => {
          const key = keyOf(c);
          const wide = widens(c);
          const yes = open ? (wide ? accepted.has(key) : !unchecked.has(key)) : proposed || (wide ? c.accepted : !c.declined);
          const answered = accepted.has(key) || unchecked.has(key) || c.accepted || c.declined;
          return (
            <li key={key} data-change={key} data-yes={yes ? '' : undefined} className="min-w-0">
              {open && wide ? (
                <ChangeAnswer c={c} yes={accepted.has(key)} no={unchecked.has(key)} answered={answered} onAnswer={(v) => answer(key, v)} />
              ) : open ? (
                <Checkbox className="flex w-full min-w-0" isSelected={yes} onChange={(next) => toggle(key, next)}>
                  <ChangeWords c={c} wide={false} />
                </Checkbox>
              ) : (
                <ChangeRead c={c} yes={yes} />
              )}
              {(c.objects.length > 0 || wide || c.message !== null) && <ChangeDetail c={c} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
