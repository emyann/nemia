/**
 * What the step takes, one chip for each thing: `thing ← from`, its edge solid for a hand-off the workflow declares, dashed for one the
 * loop hands, dotted for what the run was handed (the brief) or what is not handed on yet, each line style that is not solid noted in a
 * line. Read from the run's graph and the step's record, never from a name.
 */
import type { RunDetail, StepView } from '@/lib/runView';
import { handoffsOf } from '@/lib/handoffs';
import { runHandoffsOf } from '@/lib/runHandoffs';
import { takesOf, unmade } from '@/lib/stepSide';
import { CutTag } from '../../look';
import { Body, Label } from '@/components/ui/ds';

/** What each line style that is not solid says of itself. */
const NOTES = {
  loop: 'dashed: handed by the loop, not declared in the workflow',
  ahead: 'dotted: not handed on yet',
  brief: 'dotted: handed to the run, not by a step',
} as const;

/**
 * The step's takes as chips and the notes of the line styles present.
 * @param props.run The run the step is of.
 * @param props.step The step.
 */
export function SideTakes({ run, step }: { run: RunDetail; step: StepView }) {
  const { carried, marks } = runHandoffsOf(run);
  const arcs = handoffsOf(step.name, carried, marks);
  const made = run.steps.flatMap((s) => s.spec?.produces ?? []);
  const takes = takesOf(step.name, unmade(step.spec?.consumes ?? [], made), arcs, run.from ? 'the card' : 'the run');
  const notes = [...new Set(takes.flatMap((t) => (t.line === 'declared' ? [] : [t.line])))];
  return (
    <section data-side-takes aria-label="Takes" className="min-w-0 space-y-2">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        Takes
      </Label>
      <ul className="flex flex-wrap gap-2">
        {takes.map((take) => (
          <li key={`${take.thing}:${take.from}`} data-take={take.thing} data-take-line={take.line} className="max-w-full">
            <CutTag edge={take.line === 'declared' ? true : take.line === 'loop' ? 'dashed' : 'dotted'}>
              <Body size="small" component="span" className="inline-flex min-h-6 max-w-full items-center px-2 font-mono break-words">
                {take.thing} ← {take.from}
              </Body>
            </CutTag>
          </li>
        ))}
      </ul>
      {notes.map((line) => (
        <Body key={line} size="small" colorRole="on-surface-variant">
          {NOTES[line]}
        </Body>
      ))}
    </section>
  );
}
