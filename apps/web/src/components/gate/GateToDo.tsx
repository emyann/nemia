/**
 * What a gate asks a person to do beside approving: a row for each change behind it, its act, its title and, for a definition, what it
 * changes. A change is a yes until it is unticked; one that widens access starts unanswered and takes a Yes or a No. Each row is a
 * `ToDoRow`, so a later kind of ask is a row of the same list.
 */
import type { ReactNode } from 'react';
import { Body, Checkbox, Label, Title } from '@/components/ui/ds';
import { WidensMark } from '@/components/look';
import type { Frozen } from '../../lib/frozen';
import { ChangeDetail, keyOf, widens, type GateChanges, type Unchecked } from './GateChanges';
import { GateSection } from './GateSection';

type Change = Frozen<GateChanges>[number];

/** What a change does, in the word its row and its tick say: a new card is filed. */
const actOf = (c: Change) => {
  if (c.kind === 'Proposal') return 'Change';
  return c.action === 'create' ? 'File' : `${c.action.charAt(0).toUpperCase()}${c.action.slice(1)}`;
};

/** Whether every change is a new card, which the section's words then call cards. */
const allFiled = (changes: Frozen<GateChanges>) => changes.every((c) => c.kind === 'Card' && c.action === 'create');

/** What the section says beside its heading: how many there are, and when they happen. */
const noteOf = (changes: Frozen<GateChanges>) => {
  const [thing, done] = allFiled(changes) ? ['card', 'filed'] : ['change', 'made'];
  const many = `${changes.length} ${thing}${changes.length === 1 ? '' : 's'} · ${done} when you approve, unless unticked`;
  return changes.some(widens) ? `${many}. Answer what widens access.` : many;
};

/** One thing to do: its act, what it is, and the answer it takes, which drops under the words where the gate is narrow. */
function ToDoRow({ act, answer, children }: { act: string; answer: ReactNode; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-1 @lg/gate:grid-cols-[4rem_minmax(0,1fr)_auto]">
      <Label size="medium" component="span" className="pt-0.5 text-yours uppercase">
        {act}
      </Label>
      <div className="min-w-0 space-y-1">{children}</div>
      <div className="flex flex-wrap items-start gap-x-4 @lg/gate:-mt-3">{answer}</div>
    </div>
  );
}

/**
 * The changes behind the gate, each with the answer it takes.
 * @param props.changes The changes the gate lists.
 * @param props.unchecked The changes declined.
 * @param props.accepted The widening changes accepted.
 * @param props.onAnswer Hears both sets each time an answer changes one.
 */
export function GateToDo({
  changes,
  unchecked,
  accepted,
  onAnswer,
}: {
  changes: Frozen<GateChanges>;
  unchecked: Unchecked;
  accepted: Unchecked;
  onAnswer: (unchecked: Unchecked, accepted: Unchecked) => void;
}) {
  const answer = (key: string, said: 'yes' | 'no' | null) => {
    const no = new Set(unchecked);
    const yes = new Set(accepted);
    no.delete(key);
    yes.delete(key);
    if (said === 'yes') yes.add(key);
    if (said === 'no') no.add(key);
    onAnswer(no, yes);
  };
  return (
    <GateSection name="to-do" title="For you to do" yours note={noteOf(changes)}>
      <ul data-gate-changes="proposed" className="space-y-4">
        {changes.map((c) => {
          const key = keyOf(c);
          const wide = widens(c);
          const [no, yes] = [unchecked.has(key), wide ? accepted.has(key) : !unchecked.has(key)];
          const act = actOf(c);
          return (
            <li
              key={key}
              data-change={key}
              data-yes={yes ? '' : undefined}
              data-unanswered={yes || no ? undefined : ''}
              className="min-w-0"
            >
              <ToDoRow
                act={act}
                answer={
                  wide ? (
                    <>
                      <Checkbox isSelected={yes} onChange={(on) => answer(key, on ? 'yes' : null)} aria-label={`Yes: ${c.title}`}>
                        Yes
                      </Checkbox>
                      <Checkbox isSelected={no} onChange={(on) => answer(key, on ? 'no' : null)} aria-label={`No: ${c.title}`}>
                        No
                      </Checkbox>
                    </>
                  ) : (
                    <Checkbox isSelected={yes} onChange={(on) => answer(key, on ? null : 'no')} aria-label={`${act}: ${c.title}`}>
                      {act}
                    </Checkbox>
                  )
                }
              >
                <Title size="small" component="p" className="break-words text-on-surface">
                  {c.title}
                </Title>
                <Body size="small" component="p" colorRole="on-surface-variant" className="truncate font-mono" title={key}>
                  {key}
                </Body>
                {wide && <WidensMark phase="waiting" />}
                {(c.objects.length > 0 || wide || c.message !== null) && <ChangeDetail c={c} />}
              </ToDoRow>
            </li>
          );
        })}
      </ul>
    </GateSection>
  );
}
