/**
 * The changes a step proposes, as its gate judged them: a row for each with its act, its title and, for a definition, what it changes.
 * Where the viewer answers them a change is a yes until it is unticked, and one that widens access starts unanswered and takes a Yes or a
 * No; else they are read, as proposed or as the approval left them. With no gate, the step's own list. Nothing moves but a tick and the
 * fold of a definition's diff, each from its press.
 */
'use client';

import type { ReactNode } from 'react';
import { fieldLines, type FieldChange, type ViewPartProps } from 'objects';
import { changeSaid, keyOf, widens, type ChangeAnswers, type ChangeWord } from '../facts/changeAnswers.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import type { ViewChanges } from '../facts/viewParts.ts';
import { Body, Checkbox, Disclosure, DisclosurePanel, DisclosureTrigger, Label, Title } from '../ds/index.ts';
import { ToDoRow } from './Asks.tsx';
import { emptyWords, FieldDiff } from './FieldDiff.tsx';
import { HiddenText } from './HiddenText.tsx';
import { Json } from './Json.tsx';
import { ObjectChip } from './ObjectChip.tsx';
import { ChangeList } from './Values.tsx';
import { WidensMark } from './WidensMark.tsx';

type Change = ViewChanges[number];

/** One change's words: its action, title and key, the mark where it widens access. */
function ChangeWords({ c, wide }: { c: ViewChanges[number]; wide: boolean }) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className="font-medium">{c.kind === 'Proposal' ? 'change' : c.action}</span>
      <span className="max-w-full min-w-0 truncate" title={c.title}>
        {c.title}
      </span>
      <span className="max-w-full min-w-0 truncate font-mono text-on-surface-variant" title={keyOf(c)}>
        {keyOf(c)}
      </span>
      {wide && <WidensMark hue="yours" />}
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
function ChangeObject({ o }: { o: ViewChanges[number]['objects'][number] }) {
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
            hue="yours"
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

/**
 * What a definition change does: its objects, each with its diff, the lines it widens access by, what to know of it and why it cannot
 * apply.
 */
function ChangeDetail({ c }: { c: ViewChanges[number] }) {
  return (
    <div className="min-w-0 space-y-0.5 text-on-surface-variant" data-change-detail>
      {c.objects.map((o) => (
        <ChangeObject key={`${o.kind}/${o.name}`} o={o} />
      ))}
      {(c.widenedBy ?? []).map((line) => (
        <span key={line} className="block max-w-full break-words">
          widens: <HiddenText text={line} />
        </span>
      ))}
      {(c.warnings ?? []).map((line) => (
        <span key={line} className="block max-w-full break-words" data-change-warning>
          {line}
        </span>
      ))}
      {c.message !== null && <span className="block max-w-full break-words">cannot apply as it stands: {c.message}</span>}
    </div>
  );
}

/** A row read only, once the step is approved: what the approval left, a declined one struck through. */
function ChangeRead({ c, yes }: { c: ViewChanges[number]; yes: boolean }) {
  return (
    <Body size="medium" component="div" className={yes ? '' : 'text-on-surface-variant'}>
      <span className={yes ? '' : 'line-through'}>
        <ChangeWords c={c} wide={widens(c)} />
      </span>
      {!yes && <span className="ml-2">declined</span>}
    </Body>
  );
}

/** What a change does, in the word its row and its tick say: a new card is filed. */
const actOf = (c: Change) => {
  if (c.kind === 'Proposal') return 'Change';
  return c.action === 'create' ? 'File' : `${c.action.charAt(0).toUpperCase()}${c.action.slice(1)}`;
};

/** The control that answers a change: one tick that says its act, or a yes and a no where it widens access. */
function Answer({ c, yes, no, onSay }: { c: Change; yes: boolean; no: boolean; onSay: (word: ChangeWord) => void }) {
  if (!widens(c))
    return (
      <Checkbox isSelected={yes} onChange={(on) => onSay(on ? null : 'no')} aria-label={`${actOf(c)}: ${c.title}`}>
        {actOf(c)}
      </Checkbox>
    );
  return (
    <>
      <Checkbox isSelected={yes} onChange={(on) => onSay(on ? 'yes' : null)} aria-label={`Yes: ${c.title}`}>
        Yes
      </Checkbox>
      <Checkbox isSelected={no} onChange={(on) => onSay(on ? 'no' : null)} aria-label={`No: ${c.title}`}>
        No
      </Checkbox>
    </>
  );
}

/** One change to answer. */
function ToAnswer({ c, said, onSaid }: { c: Change; said: ChangeAnswers; onSaid: (next: ChangeAnswers) => void }) {
  const key = keyOf(c);
  const wide = widens(c);
  const no = said.declined.includes(key);
  const yes = wide ? said.accepted.includes(key) : !no;
  return (
    <li data-change={key} data-yes={yes ? '' : undefined} data-unanswered={yes || no ? undefined : ''} className="min-w-0">
      <ToDoRow act={actOf(c)} answer={<Answer c={c} yes={yes} no={no} onSay={(word) => onSaid(changeSaid(said, key, word))} />}>
        <Title size="small" component="p" className="break-words text-on-surface">
          {c.title}
        </Title>
        <Body size="small" component="p" colorRole="on-surface-variant" className="truncate font-mono" title={key}>
          {key}
        </Body>
        {wide && <WidensMark hue="yours" />}
        {(c.objects.length > 0 || wide || c.message !== null) && <ChangeDetail c={c} />}
      </ToDoRow>
    </li>
  );
}

/** What stands under a read row: what the change does, where there is anything to say of it. */
function Under({ c, children }: { c: Change; children: ReactNode }) {
  return c.objects.length > 0 || widens(c) || c.message !== null ? <div className="pl-6">{children}</div> : null;
}

/** The changes read: as proposed, or as the approval left each, a declined one said so. */
function Read({ step, changes, proposed }: { step: string; changes: ViewChanges; proposed: boolean }) {
  return (
    <section
      aria-label={`The changes behind ${step}'s gate`}
      data-gate-changes={proposed ? 'proposed' : 'approved'}
      className="space-y-2 border-t border-outline-variant pt-3"
    >
      <Label size="medium" component="h3" colorRole="on-surface-variant">
        {proposed ? 'The changes the step proposes' : 'The changes the approval left'}
      </Label>
      <ul className="space-y-1">
        {changes.map((c) => {
          const key = keyOf(c);
          const yes = proposed || (widens(c) ? c.accepted : !c.declined);
          return (
            <li key={key} data-change={key} data-yes={yes ? '' : undefined} className="min-w-0">
              <ChangeRead c={c} yes={yes} />
              <Under c={c}>
                <ChangeDetail c={c} />
              </Under>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The changes.
 * @param props.context What it is drawn from: the changes as the gate judged them, what was said of them, and what writes it.
 * @param props.items The step's own list, drawn where no gate lists any.
 * @param props.value The field's value, drawn as it came where it is no list.
 */
export function Changes({
  context: { data, does },
  items = null,
  value,
}: {
  context: ViewContext;
  items?: ViewPartProps['Changes']['items'];
  value?: unknown;
}) {
  const { step, changes, changed, given } = data;
  const { changes: onSaid } = does;
  if (changes === null || changes.length === 0) return items === null ? <Json value={value} /> : <ChangeList items={items} />;
  if (onSaid === null) return <Read step={step} changes={changes} proposed={given === null} />;
  return (
    <ul data-gate-changes="proposed" className="@container/asks min-w-0 space-y-4">
      {changes.map((c) => (
        <ToAnswer key={keyOf(c)} c={c} said={changed} onSaid={onSaid} />
      ))}
    </ul>
  );
}
