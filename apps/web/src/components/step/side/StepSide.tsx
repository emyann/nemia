/**
 * What the step bar draws of a picked step, in the order of the card: the head's one line (agent, model, effort and tries, what a step
 * does not set left out) and its spend, what it said, what it takes, what it signs off, the caps it set or proposes, its tries newest
 * first, and the links: the step's page, what it was told, and its session. Every section reads the record's own fields.
 */
import { Fragment } from 'react';
import { Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf, type HeadFact } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { useUnchecked } from '@/lib/useUnchecked';
import { Body, Button, Label } from '@/components/ui/ds';
import { RankWord } from '../../agent/RankWord';
import { PartGave } from '../part/PartGave';
import { PartSaid } from '../part/PartSaid';
import { CheckLine } from './CheckLine';
import { Spend } from '../part/PartHead';
import { SideCaps } from './SideCaps';
import { SideMemory } from './SideMemory';
import { SideTakes } from './SideTakes';
import { SideTries } from './SideTries';

/** The words of a fact the step sets, with the scale an effort is on: nothing where it sets none. */
const set = (value: string | null | undefined, on?: HeadFact['on']) =>
  value == null || value === 'none' || value === 'default' ? [] : [{ said: value, on }];

/**
 * The panel of the step `step` of `run`. It reaches 6 px into its place on either side, the room the files frame's ticks and its
 * strip's focus ring stand in.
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
  const effort = head.facts === 'none' ? undefined : head.facts.find((fact) => fact.on?.scale === 'effort');
  const line = [
    ...set(head.who === 'none' ? null : head.who.name),
    ...set(head.model),
    ...set(effort?.value, effort?.on),
    ...(step.tries.length > 1 ? set(`${step.tries.length} tries`) : []),
  ];
  const shown = step.tries.find((t) => t.try === step.shown);
  const checks = shown?.checks ?? (shown?.check ? [shown.check] : []);
  return (
    <section data-step-side={step.name} aria-label={step.name} className="-mx-1.5 flex min-w-0 flex-col gap-5 px-1.5 text-on-surface">
      <div className="flex min-w-0 flex-col gap-2">
        {line.length > 0 && (
          <Body size="medium" colorRole="on-surface-variant" data-side-line className="break-words">
            {line.map(({ said, on }, i) => (
              <Fragment key={`${said}-${i}`}>
                {i > 0 && ' · '}
                {on ? <RankWord {...on} word={said} /> : said}
              </Fragment>
            ))}
          </Body>
        )}
        {head.spend !== 'none' && <Spend spend={head.spend} bar={false} />}
        <SideMemory step={step} />
      </div>
      {part.said !== 'none' && <PartSaid step={step} said={part.said} />}
      <SideTakes run={run} step={step} />
      {(part.gave !== 'none' || checks.length > 0) && (
        <div data-side-signs-off className="min-w-0 space-y-3">
          {part.gave !== 'none' ? (
            <PartGave run={run.id} step={step} gave={part.gave} size="L" title="Signs off" />
          ) : (
            <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
              Signs off
            </Label>
          )}
          {checks.map((check, i) => (
            <CheckLine key={i} check={check} />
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
          What it was told
        </Button>
        <Button variant="outlined" size="xsmall" onPress={onTalk}>
          Its session
        </Button>
      </nav>
    </section>
  );
}
