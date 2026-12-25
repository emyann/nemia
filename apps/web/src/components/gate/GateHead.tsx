/**
 * A gate's head: what is asked and of which try, the run's title, one line of who asks, since when and what it spent of its budget, with
 * the session's five facts folded behind `Session`, the role its gate names and who holds it (`GateRole`), and the step's one line, its
 * summary. Every fact is the step part's own (`headOf`).
 */
import { XIcon } from 'lucide-react';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, IconButton, Label, Title } from '@/components/ui/ds';
import { Glyph } from '@/components/look';
import type { RunDetail, StepView } from '@/lib/runView';
import type { PartHead } from '@/lib/stepPart';
import { summaryShown } from '@/lib/transcript';
import { GateRole } from './GateRole';

/** What the step spent, and of what budget where it has one: `$4.40 spent of $12`. */
function Spent({ step }: { step: StepView }) {
  if (step.spent === null) return null;
  return (
    <span data-gate-spent>
      <span className="text-on-surface">{step.spent.said} spent</span>
      {step.budget && ` of ${step.budget.said}`}
    </span>
  );
}

/** The session's five facts, a label and a value a line. */
function Session({ facts }: { facts: Exclude<PartHead['facts'], 'none'> }) {
  return (
    <dl data-gate-session className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 pt-2">
      {facts.map((fact) => (
        <div key={fact.key} className="contents">
          <Body size="small" component="dt" colorRole="on-surface-variant">
            {fact.key}
          </Body>
          <Body size="small" component="dd" data-fact={fact.key} className="m-0 font-mono break-words text-on-surface">
            {fact.value}
          </Body>
        </div>
      ))}
    </dl>
  );
}

/**
 * The head of the gate of `step`.
 * @param props.run The run the gate is in.
 * @param props.step The gated step, as the run's view has it.
 * @param props.head The step's head, as its part's model says it.
 * @param props.title The run's title, or null where the page around the gate says it already.
 * @param props.onClose What closes the sheet the gate is in; none where it stands on a page.
 */
export function GateHead({
  run,
  step,
  head,
  title,
  onClose,
}: {
  run: Pick<RunDetail, 'id' | 'factory'>;
  step: StepView;
  head: PartHead;
  title: string | null;
  onClose?: (() => void) | undefined;
}) {
  const facts = head.facts === 'none' ? null : head.facts;
  return (
    <header data-gate-head className="min-w-0 space-y-3 pb-5">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <Label
          size="medium"
          component={title === null ? 'h2' : 'p'}
          data-gate-eyebrow
          data-wait-ring
          className="min-w-0 break-words text-yours uppercase"
        >
          Approve {step.name}
          {step.current && ` · try ${step.current.try}`}
        </Label>
        {onClose && <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />}
      </div>
      {title !== null && (
        <Title size="large" component="h2" className="break-words">
          {title}
        </Title>
      )}
      <Disclosure>
        <Body
          size="small"
          component="div"
          colorRole="on-surface-variant"
          data-gate-meta
          className="flex flex-wrap items-center gap-x-5 gap-y-1"
        >
          {head.who !== 'none' && (
            <span data-gate-who className="inline-flex min-w-0 items-center gap-2 text-on-surface">
              <Glyph name="agents" size={16} />
              <span className="min-w-0 break-words">{head.who.name}</span>
            </span>
          )}
          {head.time !== 'none' && (
            <span data-gate-waiting>
              <span className="text-on-surface">waiting {head.time.value}</span> {head.time.note}
            </span>
          )}
          <Spent step={step} />
          {facts && (
            <span className="inline-flex">
              <DisclosureTrigger className="min-h-6 gap-1 px-0 py-0">
                <Body size="small" component="span" colorRole="on-surface-variant">
                  Session
                </Body>
              </DisclosureTrigger>
            </span>
          )}
        </Body>
        {facts && (
          <DisclosurePanel isUnstyled>
            <Session facts={facts} />
          </DisclosurePanel>
        )}
      </Disclosure>
      {step.gate?.role && <GateRole run={run} role={step.gate.role} />}
      {step.closeout && (
        <Title size="medium" component="p" data-gate-summary className="break-words text-on-surface">
          {summaryShown(step.closeout.summary)}
        </Title>
      )}
    </header>
  );
}
