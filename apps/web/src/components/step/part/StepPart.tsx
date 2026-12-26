/**
 * A step's part: one model (`stepPartOf`, lib/stepPart.ts) drawn on the graph's node (S) and in the waiting card's modal (M) by leaving
 * slots out, never by reordering them (`slotsOf`): its head, what it asks of you, what it said and what it gave. So the node, the card and
 * the step's page, which draws the same model whole, cannot disagree.
 */
import type { ReactNode } from 'react';
import type { AgentListing } from '@/lib/api/agents';
import type { RunDetail, StepView } from '@/lib/runView';
import { useUnchecked } from '@/lib/useUnchecked';
import { slotsOf, stepPartOf, type PartSize, type StepPartModel } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { cn } from '@/lib/utils';
import { CutFrame, type FrameHue } from '../../look';
import { SentAsk } from '../../gate/SentAsk';
import { sentAt } from '@/lib/sent';
import { PartAsks } from './PartAsks';
import { PartGave } from './PartGave';
import { PartHead } from './PartHead';
import { PartSaid } from './PartSaid';

/** The agents a head names a role from: as the agents' listing gives them. */
type Agents = ReadonlyArray<Pick<AgentListing, 'name' | 'role'>>;

/** How wide each size is drawn: the node's width, and the card's. */
const WIDTH: Record<PartSize, string> = { S: 'w-56', M: 'w-[416px] max-w-full' };

/** The space inside each size's frame. */
const INSIDE: Record<PartSize, string> = { S: 'gap-1.5 p-2.5', M: 'gap-3.5 p-4' };

/** What the step asks of a person, or their answer where it is sent and not picked up, which the graph's node says by its word. */
function AsksSlot({ run, step, asks, size }: { run: RunDetail; step: StepView; asks: StepPartModel['asks']; size: PartSize }) {
  const sent = size === 'S' ? null : sentAt(run, step.name);
  if (sent) return <SentAsk sent={sent} />;
  return asks === 'none' ? null : <PartAsks run={run} step={step} asks={asks} size={size} />;
}

/** One slot of the part but its head, drawn where the step holds something for it. */
function Slot({
  slot,
  part,
  run,
  step,
  size,
}: {
  slot: Exclude<ReturnType<typeof slotsOf>[number]['slot'], 'head'>;
  part: StepPartModel;
  run: RunDetail;
  step: StepView;
  size: PartSize;
}) {
  if (slot === 'asks') return <AsksSlot run={run} step={step} asks={part.asks} size={size} />;
  if (slot === 'said') return part.said === 'none' ? null : <PartSaid step={step} said={part.said} />;
  return part.gave === 'none' ? null : <PartGave run={run} step={step} gave={part.gave} size={size} />;
}

/**
 * The part of the step `step` of the run's view `view`, at `size`. `agents` gives its agent a role where they are read; `now` the
 * instant its times are said at, else the clock, read again every 30 seconds. `frame`, for a caller that gives the frame (the approve
 * modal, whose one frame holds its title too), draws the part's body in place of its own cut frame, told the hue the frame would wear.
 * @param props.view The run's view the step is read from.
 * @param props.step The step's name.
 * @param props.size The size it is drawn at.
 * @param props.agents The agents its head names a role from.
 * @param props.now The instant its times are said at.
 * @param props.id The part's anchor.
 * @param props.frame The caller's frame around the body, given the body and its hue; the part's own cut frame by default.
 */
export function StepPart({
  view,
  step,
  size,
  agents,
  now,
  id,
  frame,
}: {
  view: RunDetail;
  step: string;
  size: PartSize;
  agents?: Agents | undefined;
  now?: Date;
  id?: string;
  frame?: (body: ReactNode, hue: FrameHue) => ReactNode;
}) {
  const ticking = useNow(30_000);
  const unchecked = useUnchecked();
  const part = stepPartOf(view, step, now ?? new Date(ticking), agents, unchecked);
  const own = view.steps.find((s) => s.name === step);
  const body = (
    <article
      id={id}
      data-step-part={size}
      data-step-name={step}
      aria-label={step}
      className={cn('flex min-w-0 flex-col text-on-surface', INSIDE[size])}
    >
      {slotsOf(part, size).map(({ slot }) =>
        slot === 'head' ? (
          <PartHead key={slot} head={part.head} size={size} />
        ) : (
          own && <Slot key={slot} slot={slot} part={part} run={view} step={own} size={size} />
        ),
      )}
    </article>
  );
  if (frame) return frame(body, part.head.hue);
  return (
    <CutFrame hue={part.head.hue} size={size === 'S' ? 12 : 24} className={WIDTH[size]}>
      {body}
    </CutFrame>
  );
}
