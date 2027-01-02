/**
 * What a person answered the try before with, in a gate: folded to one line, since the step has acted on it; opened, the words whole and
 * who gave them, and whose decision it was. Nothing where nobody answered.
 */
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger } from 'ui/ds';
import type { StepView } from '@/lib/runView';
import { Actor, Decision } from 'ui/parts';

/**
 * The earlier answer of the gate of `step`, that its shown try was asked with.
 * @param props.step The gated step, as the run's view has it.
 */
export function GateAnswer({ step }: { step: StepView }) {
  const shown = step.tries.find((t) => t.try === step.shown);
  if (!shown?.answer) return null;
  return (
    <section data-gate-section="answer" aria-label="Your earlier answer" className="min-w-0 border-t border-outline-variant py-5">
      <Disclosure>
        <DisclosureTrigger className="min-h-6 px-0 py-0">
          <Body size="medium" component="span" className="block truncate text-on-surface">
            Your answer on try {shown.try - 1}: {shown.answer.replace(/\s+/g, ' ')}
          </Body>
        </DisclosureTrigger>
        <DisclosurePanel isUnstyled>
          <div className="space-y-1 pt-2">
            <Body size="medium" data-your-answer className="break-words whitespace-pre-wrap">
              {shown.answer}
            </Body>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Actor actor={shown.answeredBy} />
              <Decision decided={shown.decided} />
            </div>
          </div>
        </DisclosurePanel>
      </Disclosure>
    </section>
  );
}
