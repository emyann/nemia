/**
 * One step on the run's page, a row: its mark and name (and its try where it was tried again), its agent, a plain fact read from the
 * run alone (`factOf`: what it sent, the route it took, the conditions it met, the thing it made, else its state), its spend only past
 * about 70% of its cap (`spendShown`), and when it ended; under them, outside the press, the condition it waits on (`ConditionLine`).
 * Pressing it shows the step in the frame's bar, which reads it. It lays out by
 * the room of the page: below `@3xl/page` its fact and its end take a second line.
 */
import type { AgentListing } from '@/lib/api/agents';
import { stepAnchor } from '@/lib/asks';
import { instantWords } from '@/lib/instant';
import { factNodeOf, factOf, spendShown } from '@/lib/runOverview';
import type { RunDetail, StepView } from '@/lib/runView';
import { cardsWords } from '@/lib/sentWords';
import { headOf } from '@/lib/stepPart';
import { joinCountWords } from 'objects';
import { useBar } from '@/lib/useBar';
import { useNow } from '@/lib/useNow';
import { awaitedNow } from '@/lib/waitLine';
import { Body, Pressable } from '@/components/ui/ds';
import { ConditionLine, CutFrame, MarkOutline } from '../look';

/** What a step sent, in words. */
const sentWords = (sent: NonNullable<StepView['sent']>) => {
  if ('run' in sent) return `started the run ${sent.run}`;
  if ('runs' in sent) return `started ${sent.runs.length} ${sent.runs.length === 1 ? 'run' : 'runs'}`;
  if ('card' in sent) return `sent the card ${sent.card}`;
  return cardsWords(sent.cards);
};

/** A fact in words: what the node sent, the route it took, the conditions it met, the thing it made, else its state word `state`. */
const factWords = (fact: ReturnType<typeof factOf>, node: ReturnType<typeof factNodeOf>, own: StepView, state: string) => {
  if (own.join && fact !== 'skipped') return joinCountWords(own.join);
  if (fact === 'skipped') return 'skipped';
  if (fact === 'sent' && own.sent) return sentWords(own.sent);
  if (fact === 'routed') return `took the route ${node.routed}`;
  if (fact === 'waited') return `met ${node.met} ${node.met === 1 ? 'condition' : 'conditions'}`;
  return fact === 'made' ? node.made : state;
};

/** Whether the step's row shows its spend: it has a cap and its tries reached about 70% of it (`spendShown`). */
const spendNeeded = (own: StepView) =>
  own.budget !== null && spendShown(Math.round((own.spent?.usd ?? 0) * 100), Math.round(own.budget.usd * 100));

/**
 * The step `step` of `run`, a row at its anchor (`#step-<name>`).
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
  const own = run.steps.find((s) => s.name === step);
  const head = headOf({ run, step, detail: run, agents, now });
  const kind = run.graph.nodes.find((n) => n.name === step)?.kind ?? 'step';
  if (!own) return null;
  const node = factNodeOf(run, own);
  const fact = factOf(node);
  const said = factWords(fact, node, own, head.word);
  const showSpend = spendNeeded(own);
  const awaited = awaitedNow(own);
  const ended = own.attempts.latest?.endedAt ?? null;
  return (
    <CutFrame hue={head.hue} size={12} className="w-full scroll-mt-4">
      <article id={stepAnchor(step)} data-step-row={step} aria-label={step} className="min-w-0">
        <Pressable
          data-step-open={step}
          className="flex w-full min-w-0 flex-wrap items-baseline justify-start gap-x-4 gap-y-1 p-3 text-left"
          onPress={() => bar.show({ kind: 'step', run: run.id, step })}
        >
          <span className="flex min-w-0 items-center gap-2 self-center">
            <MarkOutline kind={kind} gate={own.gate !== null} size={20} />
            <Body size="medium" component="span" className="min-w-0 truncate font-mono font-medium">
              {step}
            </Body>
          </span>
          {head.who !== 'none' && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-step-row-agent className="font-mono">
              {head.who.name}
            </Body>
          )}
          <Body size="medium" component="span" data-step-row-fact={fact} className="min-w-0 flex-1 basis-48 break-words">
            {said}
          </Body>
          {showSpend && own.budget && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-step-row-spend className="font-mono">
              {own.budget.of ?? own.budget.said}
            </Body>
          )}
          {ended !== null && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-step-row-ended className="@3xl/page:ml-auto">
              {instantWords(new Date(ended), now)}
            </Body>
          )}
          {own.note && (
            <Body size="small" component="span" colorRole="on-surface-variant" data-step-row-note className="order-last w-full break-words">
              {own.note}
            </Body>
          )}
        </Pressable>
        {awaited && (
          <div data-step-row-wait className="px-3 pb-3">
            <ConditionLine line={awaited.line} byHand={awaited.byHand} />
          </div>
        )}
      </article>
    </CutFrame>
  );
}
