/**
 * A step's part: one model (`stepPartOf`, lib/stepPart.ts) drawn at three sizes — on the graph's node (S), in the waiting card's
 * modal (M), and
 * whole in the ledger, the step bar and the step's page (L) — by leaving slots out, never by reordering them (`slotsOf`): its head, what
 * it asks of you, its approval, what it got, what it said, what an earlier try was offered, what it gave,
 * and its detail. So the node, the card, the ledger's row, the bar
 * and the step's page cannot disagree. Each step keeps its own try picker, the address keeping the choice (`?try=`), and every slot is
 * of that try.
 */
import type { ReactNode } from 'react';
import type { AgentListing } from '@/lib/api/agents';
import type { RunDetail, StepView } from '@/lib/runView';
import { useUnchecked } from '@/lib/useUnchecked';
import { SAID_ANCHOR, slotsOf, stepPartOf, type PartSize, type StepPartModel } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { cn } from '@/lib/utils';
import { CutFrame, type FrameHue } from '../../look';
import { Approved } from '../../gate/Gate';
import { LazyBlocked } from '../../remedy/LazyBlocked';
import { SentAsk } from '../../gate/SentAsk';
import { sentAt } from '@/lib/sent';
import { PartAsks } from './PartAsks';
import { PartDetail } from './PartDetail';
import { PartGave } from './PartGave';
import { PartGot } from './PartGot';
import { PartHead } from './PartHead';
import { PartSaid } from './PartSaid';
import { TryPicker } from './TryPicker';

/** The agents a head names a role from: as the agents' listing gives them. */
type Agents = ReadonlyArray<Pick<AgentListing, 'name' | 'role'>>;

/** How wide each size is drawn: the node's width, the card's, and the whole of what holds it. */
const WIDTH: Record<PartSize, string> = { S: 'w-56', M: 'w-[416px] max-w-full', L: 'w-full' };

/** The space inside each size's frame. */
const INSIDE: Record<PartSize, string> = { S: 'gap-1.5 p-2.5', M: 'gap-3.5 p-4', L: 'gap-4 p-4' };

/** The anchor of what the step said at each size: whole alone, as its page draws it, so a card over that page repeats none. */
const SAID_AT: Record<PartSize, string | undefined> = { S: undefined, M: undefined, L: SAID_ANCHOR };

/** The approval of a step, where it has one, with what it asks around its gate, the caps it set and the changes it left. */
function PartApproved({ run, step, approval }: { run: RunDetail; step: StepView; approval: StepPartModel['approved'] }) {
  if (approval === 'none') return null;
  const { budgets, changes } = step.gate ?? {};
  return <Approved run={run.id} step={step.name} approval={approval} asks={step.stepAsks} budgets={budgets} changes={changes} />;
}

/** What an earlier try was offered to get out of its stop, a record with no press; nothing where it was offered none. */
const PartOffered = ({ offered }: { offered: StepPartModel['offered'] }) =>
  offered === 'none' ? null : (
    <div className="space-y-6">
      {offered.map((blocker, at) => (
        // oxlint-disable-next-line react/no-array-index-key -- a record is kept by its place, and never moves
        <LazyBlocked key={at} blocker={blocker} />
      ))}
    </div>
  );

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
  if (slot === 'approved') return <PartApproved run={run} step={step} approval={part.approved} />;
  if (slot === 'got') return part.got === 'none' ? null : <PartGot run={run} got={part.got} />;
  if (slot === 'said') return part.said === 'none' ? null : <PartSaid step={step} said={part.said} id={SAID_AT[size]} />;
  if (slot === 'offered') return <PartOffered offered={part.offered} />;
  if (slot === 'gave') return part.gave === 'none' ? null : <PartGave run={run.id} step={step} gave={part.gave} size={size} />;
  return part.detail === 'none' ? null : <PartDetail run={run} step={step} detail={part.detail} />;
}

/**
 * The part of the step `step` of the run's view `view`, at `size`. `agents` gives its agent a role where they are read; `now` the
 * instant its times are said at, else the clock, read again every 30 seconds. `here` is where the head links to no page: the step's own
 * page, and the step's bar, whose menu opens it; `id` the part's anchor, as the ledger names it (`step-<name>`). `frame`, for a caller
 * that gives the frame (the approve modal, whose one frame holds its title too; the step's bar, which is one), draws the part's body in
 * place of its own cut frame, told the hue the frame would wear.
 * @param props.view The run's view the step is read from.
 * @param props.step The step's name.
 * @param props.size The size it is drawn at.
 * @param props.agents The agents its head names a role from.
 * @param props.now The instant its times are said at.
 * @param props.here Whether its head links to no page: on the step's own page, or in its bar.
 * @param props.id The part's anchor.
 * @param props.frame The caller's frame around the body, given the body and its hue; the part's own cut frame by default.
 */
export function StepPart({
  view,
  step,
  size,
  agents,
  now,
  here = false,
  id,
  frame,
}: {
  view: RunDetail;
  step: string;
  size: PartSize;
  agents?: Agents | undefined;
  now?: Date;
  here?: boolean;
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
          <div key={slot} className="flex flex-col gap-2">
            <PartHead head={part.head} size={size} action={size === 'L' && !here} />
            {size === 'L' && own && <TryPicker step={step} tries={own.tries} shown={own.shown} />}
          </div>
        ) : (
          own && <Slot key={slot} slot={slot} part={part} run={view} step={own} size={size} />
        ),
      )}
    </article>
  );
  if (frame) return frame(body, part.head.hue);
  return (
    <CutFrame hue={part.head.hue} size={size === 'S' ? 12 : 24} className={cn(WIDTH[size], size === 'L' && 'scroll-mt-4')}>
      {body}
    </CutFrame>
  );
}
