/**
 * What a gate asks a person to do beside approving, one list: first each thing only they can do, ticked when it is done, whenever that is
 * (`DoRow`), then a row for each change behind the gate, its act, its title and, for a definition, what it changes. A change is a yes
 * until it is unticked; one that widens access starts unanswered and takes a Yes or a No.
 */
import { Body, Checkbox, Title } from '@/components/ui/ds';
import { WidensMark } from '@/components/look';
import { thingsNote, type AskView } from '../../lib/askStands';
import type { Frozen } from '../../lib/frozen';
import { DoRow, ToDoRow, type TickAt } from './AskRows';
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

/** What the section says of the changes: how many there are, and when they happen. */
const changesNote = (changes: Frozen<GateChanges>) => {
  const [thing, done] = allFiled(changes) ? ['card', 'filed'] : ['change', 'made'];
  const many = `${changes.length} ${thing}${changes.length === 1 ? '' : 's'} · ${done} when you approve, unless unticked`;
  return changes.some(widens) ? `${many}. Answer what widens access.` : many;
};

/** What the section says beside its heading: its things to do, then its changes, each where there is one. */
const noteOf = (things: readonly AskView[], changes: Frozen<GateChanges>) =>
  [thingsNote(things), changes.length > 0 ? changesNote(changes) : null].filter((said) => said !== null).join(' · ');

/**
 * The things to do and the changes behind the gate, each with the answer it takes.
 * @param props.things The things only a person can do that the step asks.
 * @param props.at Where a thing to do is ticked.
 * @param props.changes The changes the gate lists.
 * @param props.unchecked The changes declined.
 * @param props.accepted The widening changes accepted.
 * @param props.onAnswer Hears both sets each time an answer changes one.
 */
export function GateToDo({
  things,
  at,
  changes,
  unchecked,
  accepted,
  onAnswer,
}: {
  things: readonly AskView[];
  at: TickAt;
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
    <GateSection name="to-do" title="For you to do" yours note={noteOf(things, changes)}>
      <ul data-gate-changes={changes.length > 0 ? 'proposed' : undefined} className="space-y-4">
        {things.map((ask) => (
          <li key={ask.name} className="min-w-0">
            <DoRow ask={ask} at={at} />
          </li>
        ))}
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
