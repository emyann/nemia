/**
 * One step on the run's page, closed: what the run alone says of it — its name and state, its agent, its try and round, its cost and its
 * one-line sign-off (`current.summary`) — and nothing read of the step. Pressing it opens the step in the frame's side sheet, which
 * reads it.
 * It wraps from about 360 px: the facts take a second line, and the sign-off wraps under them.
 */
import type { AgentListing } from '@/lib/api/agents';
import { stepAnchor } from '@/lib/asks';
import type { RunDetail } from '@/lib/runView';
import { headOf } from '@/lib/stepPart';
import { useBar } from '@/lib/useBar';
import { useNow } from '@/lib/useNow';
import { Body, Pressable } from '@/components/ui/ds';
import { CutFrame } from '../look';
import { PartHead } from '../step/part/PartHead';

/**
 * The step `step` of `run`, a closed row at its anchor (`#step-<name>`).
 * @param props.run The run, as it says its steps alone.
 * @param props.step The step's name.
 * @param props.agents The agents, each by name and role, once read; undefined before.
 */
export function StepRow({
  run,
  step,
  agents,
}: {
  run: RunDetail;
  step: string;
  agents?: ReadonlyArray<Pick<AgentListing, 'name' | 'role'>> | undefined;
}) {
  const bar = useBar();
  const now = new Date(useNow(30_000));
  const head = headOf({ run, step, detail: run, agents, now });
  const row = run.steps.find((s) => s.name === step);
  const facts = [
    head.who === 'none' ? null : head.who.name,
    head.round === 'none' ? null : head.round,
    head.spend === 'none' ? null : head.spend.said,
  ].filter((fact) => fact !== null);
  const summary = row?.current?.summary ?? null;
  return (
    <CutFrame hue={head.hue} size={12} className="w-full scroll-mt-4">
      <article id={stepAnchor(step)} data-step-row={step} aria-label={step} className="min-w-0">
        <Pressable
          aria-label={`Open ${step}`}
          data-step-open={step}
          className="flex w-full min-w-0 flex-col items-stretch justify-start gap-1.5 p-3 text-left"
          onPress={() => bar.show({ kind: 'step', run: run.id, step })}
        >
          <PartHead head={head} size="S" />
          {facts.length > 0 && (
            <Body size="small" colorRole="on-surface-variant" data-step-row-facts className="flex flex-wrap gap-x-2 font-mono">
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </Body>
          )}
          {summary !== null && (
            <Body size="medium" data-step-row-line className="break-words">
              {summary}
            </Body>
          )}
        </Pressable>
      </article>
    </CutFrame>
  );
}
