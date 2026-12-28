/**
 * The sections of a gate about files, each the package's `Files` under the gate's own heading: those the step handed on, looked at before
 * the person answers (`GateFiles`), those the gate asks a yes for (`GateOwed`), and those it was answered about (`GateAnswered`). Nothing
 * is sent here: the gate's press sends every answer (`Gate.tsx`). The count of the files left rolls from the press that answers one.
 */
import { useRef } from 'react';
import type { StepView } from '@/lib/runView';
import { filesShown } from 'ui/facts/filesShown';
import { allAccepted, answersStanding, filesLeft, freeOf, type AnsweredFile } from 'ui/facts/gateOwed';
import type { ViewContext } from 'ui/facts/viewContext';
import { Files, RollingCount } from 'ui/parts';
import { Button } from 'ui/ds';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewRun } from '@/lib/viewContext';
import { GateSection } from './GateSection';

/**
 * The section of the files a step named: none where its author wrote a view for the gate, which shows what it places, nor where the frame
 * can show none of them.
 * @param props.step The gated step, as the run's view has it.
 * @param props.context The context of its closeout.
 */
export function GateFiles({ step, context }: { step: StepView; context: ViewContext }) {
  if (step.closeout?.gateView !== undefined || filesShown(context.data.files, 'panel').framed.length === 0) return null;
  return (
    <GateSection name="files" title="Files">
      <Files context={context} which="handed" />
    </GateSection>
  );
}

/**
 * The section of the files a gate asks a yes for: how many are left, or why they are not read, and one press that accepts every one free to
 * answer; nothing where it asks about none.
 * @param props.context The context of the gated step's closeout.
 */
export function GateOwed({ context }: { context: ViewContext }) {
  const section = useRef<HTMLDivElement>(null);
  const { owed, judged } = context.data;
  const { files: onAnswers } = context.does;
  if (owed === null) return null;
  const left = filesLeft(owed.items, answersStanding(judged)).length;
  const acceptAll = () => {
    onAnswers?.(allAccepted(owed.items, judged));
    section.current?.querySelector<HTMLElement>('[data-answer="accept"]')?.focus();
  };
  return (
    <GateSection
      name="owed"
      title="Changed files"
      note={
        owed.message ?? (
          <span data-files-left={left}>
            <RollingCount value={left} /> left
          </span>
        )
      }
      action={
        onAnswers && left > 1 && freeOf(owed.items, judged).length > 0 ? (
          <Button variant="outlined" size="xsmall" data-accept-all onPress={acceptAll}>
            Accept all
          </Button>
        ) : undefined
      }
    >
      <div ref={section}>
        <Files context={context} which="asked" />
      </div>
    </GateSection>
  );
}

/** How many files were accepted and declined, in words, a side with none left out. */
const countsOf = (files: readonly AnsweredFile[]) =>
  (['accept', 'decline'] as const)
    .map((answer) => ({ answer, count: files.filter((file) => file.said.answer === answer).length }))
    .filter(({ count }) => count > 0)
    .map(({ answer, count }) => `${count} ${answer === 'accept' ? 'accepted' : 'declined'}`)
    .join(' · ');

/**
 * The section of the files a gate was answered about, at the try the step shows.
 * @param props.run The run's facts.
 * @param props.step The gated step, as the run's view has it.
 */
export function GateAnswered({ run, step }: { run: ViewRun; step: StepView }) {
  const context = useViewContext(run, step, null);
  return (
    <div className="min-w-0">
      <GateSection name="answered" title="Changed files" note={countsOf(context.data.answered)}>
        <Files context={context} which="asked" />
      </GateSection>
    </div>
  );
}
