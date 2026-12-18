/**
 * What the step bar draws of a picked step, in the order of the card: the head's one line (agent, model, effort and tries, what a step
 * does not set left out) and its spend, what it said, what it takes, what it signs off, the caps it set or proposes, its tries newest
 * first, and the links: the step's page, what it was told, and its session. Every section reads the record's own fields.
 */
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { useUnchecked } from '@/lib/useUnchecked';
import { Body, Button, Label } from '@/components/ui/ds';
import { PartGave } from '../part/PartGave';
import { PartSaid } from '../part/PartSaid';
import { CheckVerdictWords } from '../Closeout';
import { SideCaps } from './SideCaps';
import { SideTakes } from './SideTakes';
import { SideTries } from './SideTries';

/** The words of a fact the step sets: nothing where it sets none. */
const set = (value: string | null | undefined) => (value == null || value === 'none' || value === 'default' ? [] : [value]);

/**
 * The panel of the step `step` of `run`.
 * @param props.run The run the step is of.
 * @param props.step The step, read.
 * @param props.onTold What "What it was told" does.
 * @param props.onTalk What "Its session" does.
 */
export function StepSide({ run, step, onTold, onTalk }: { run: RunDetail; step: StepView; onTold: () => void; onTalk: () => void }) {
  const agents = useQuery(agentsQuery);
  const ticking = useNow(30_000);
  const unchecked = useUnchecked();
  const part = stepPartOf(run, step.name, new Date(ticking), agents.data, unchecked);
  const { head } = part;
  const line = [
    ...set(head.who === 'none' ? null : head.who.name),
    ...set(head.model),
    ...set(step.filed?.effort ?? step.spec?.effort),
    ...(step.tries.length > 1 ? [`${step.tries.length} tries`] : []),
  ].join(' · ');
  const shown = step.tries.find((t) => t.try === step.shown);
  const checks = shown?.checks ?? (shown?.check ? [shown.check] : []);
  return (
    <section data-step-side={step.name} aria-label={step.name} className="flex min-w-0 flex-col gap-5 text-on-surface">
      <div className="flex min-w-0 flex-col gap-2">
        {line && (
          <Body size="medium" colorRole="on-surface-variant" data-side-line className="break-words">
            {line}
          </Body>
        )}
        {head.spend !== 'none' && (
          <div
            data-side-spend
            data-step-spend="words"
            className="flex flex-wrap items-baseline gap-x-2.5 border-t border-outline-variant pt-3"
          >
            <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
              {head.spend.label}
            </Label>
            <Body size="medium" component="span" className="font-mono">
              {head.spend.said}
            </Body>
            {head.spend.kind === 'words' && head.spend.note && (
              <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
                {head.spend.note}
              </Body>
            )}
          </div>
        )}
      </div>
      {part.said !== 'none' && <PartSaid step={step} said={part.said} />}
      <SideTakes run={run} step={step} />
      {(part.gave !== 'none' || checks.length > 0) && (
        <div data-side-signs-off className="min-w-0 space-y-3">
          {part.gave !== 'none' ? (
            <PartGave step={step} gave={part.gave} size="L" title="Signs off" />
          ) : (
            <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
              Signs off
            </Label>
          )}
          {checks.map((check, i) => (
            <Body key={i} size="small" component="div">
              <CheckVerdictWords verdict={check.verdict} />
            </Body>
          ))}
        </div>
      )}
      <SideCaps step={step} />
      <SideTries step={step} />
      <nav aria-label="Links" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          to="/runs/$runId/steps/$step"
          params={{ runId: run.id, step: step.name }}
          className="font-medium text-on-surface underline underline-offset-2"
        >
          Open the step
        </Link>
        <Button variant="outlined" size="xsmall" onPress={onTold}>
          Brief
        </Button>
        <Button variant="outlined" size="xsmall" onPress={onTalk}>
          Its session
        </Button>
      </nav>
    </section>
  );
}
