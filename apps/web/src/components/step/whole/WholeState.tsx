/**
 * What there is to say of a step in place of a closeout it has not given, beside its state, which the head over it says already: the
 * message it is served with, what it waits on, its note, a closeout that does not read as it came, and the files it left so far. Every word
 * is the step's own; nothing of it to say, it draws nothing.
 */
import { FileChips } from '@/components/run/Artifacts';
import { Body } from '@/components/ui/ds';
import type { RunDetail, StepView } from '@/lib/runView';
import { newsOf, sentenceOf, standOf } from '@/lib/stepNews';
import { stepFilesOf, type StepPartModel } from '@/lib/stepPart';
import { Note, Waits } from '../part/PartHead';
import { PartSaid } from '../part/PartSaid';

/**
 * What there is to say of the step.
 * @param props.run The run.
 * @param props.step The step.
 * @param props.part Its part.
 * @param props.title The page's title, which says the message already for a node that runs no session; null where it is its name.
 * @param props.headed Whether a head over this says the step's state now; where none does, or an earlier try is shown, the state is said here.
 */
export function WholeState({
  run,
  step,
  part,
  title,
  headed,
}: {
  run: RunDetail;
  step: StepView;
  part: StepPartModel;
  title: string | null;
  headed: boolean;
}) {
  const { head, said } = part;
  const { state, word, now } = standOf(step, head);
  const news = newsOf(step, head);
  const standing = now ? (headed ? null : sentenceOf(word)) : `Try ${step.shown}: ${word}`;
  const { unnamed } = stepFilesOf(step);
  return (
    <div data-step-state={state} className="flex min-w-0 flex-col gap-4">
      {standing !== null && (
        <Body size="large" data-state-word className="m-0">
          {standing}
        </Body>
      )}
      {news !== null && news !== title && (
        <Body size="medium" data-state-news className="m-0 break-words">
          {news}
        </Body>
      )}
      {now && head.waits !== 'none' && <Waits waits={head.waits} />}
      {now && head.note !== 'none' && sentenceOf(head.note.text) !== news && <Note note={head.note} />}
      {said !== 'none' && said.kind === 'unreadable' && <PartSaid step={step} said={said} />}
      {unnamed.length > 0 && <FileChips files={unnamed} run={run.id} step={step.name} />}
    </div>
  );
}
