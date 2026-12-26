import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouterState, useSearch } from '@tanstack/react-router';
import { StepRead } from '@/components/step/StepRead';
import { agentsQuery } from '@/lib/api/agents';
import { broughtFacts, broughtPart } from '@/lib/brought';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';
import { atCurrentTry, shownMessageOf, type RunDetail, type StepView } from '@/lib/runView';
import { sentAt } from '@/lib/sent';
import { sessionStandIn } from '@/lib/sessionStand';
import { chipHolding, chipShown, chipSought, inChipsOf, nodeChipsOf, outChipsOf, stepTitleOf, type InChip } from '@/lib/stepChips';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { useUnchecked } from '@/lib/useUnchecked';
import { gateCounts, GateHeld } from '../gate/GateHeld';
import { SentAsk } from '../gate/SentAsk';
import { LazyBlocked } from '../remedy/LazyBlocked';
import { PartAsks } from './part/PartAsks';
import { PartDetail } from './part/PartDetail';
import { WholeAside } from './whole/WholeAside';
import { WholeHead } from './whole/WholeHead';
import { WholeMain } from './whole/WholeMain';
import { WholePlate } from './whole/WholePlate';

/**
 * The page of a run's step, or what stands in its place until it is read, or where it cannot be (`StepRead`).
 * @param props.runId The run's id.
 * @param props.name The step's name.
 * @param props.gone Whether the store had no such run as the page loaded (`loadRun`).
 */
export function StepPage({ runId, name, gone }: { runId: string; name: string; gone: boolean }) {
  return (
    <StepRead runId={runId} name={name} gone={gone}>
      {(run, step) => <StepWhole run={run} step={step} />}
    </StepRead>
  );
}

/** How many a thing the step takes holds, where the step that made it is read and its chip counts them. */
function countOf(run: RunDetail, { maker, thing }: InChip) {
  const step = run.steps.find((s) => s.name === maker);
  if (step === undefined || !step.read) return null;
  const outs = outChipsOf(step, 'none');
  const held = chipHolding(outs, thing);
  return outs.find((chip) => chip.key === held)?.count ?? null;
}

/** The views of its own the page offers: its full report, its instructions, and what its gate asks beside its questions. */
function viewsOf(step: StepView, part: StepPartModel, asked: boolean) {
  const { said, got, detail } = part;
  const told = got !== 'none' || (detail !== 'none' && (detail.told !== null || detail.layers !== null || Boolean(detail.body)));
  const { files, unread, toDo, changes, budgets } = gateCounts(atCurrentTry(step));
  const gate = asked && (unread || files + toDo + changes + budgets > 0);
  return { report: said !== 'none', told, gate };
}

/** What the step asks of a person that is no gate, its answer sent and not picked up, or what an earlier try was offered. */
function AsksBand({ run, step, part, asked }: { run: RunDetail; step: StepView; part: StepPartModel; asked: boolean }) {
  const sent = sentAt(run, step.name);
  const { asks, offered } = part;
  return (
    <div data-asks-band className="flex max-w-3xl min-w-0 flex-col gap-6 empty:hidden">
      {sent !== null ? <SentAsk sent={sent} /> : asks !== 'none' && !asked && <PartAsks run={run} step={step} asks={asks} size="M" />}
      {offered !== 'none' &&
        offered.map((blocker, at) => (
          // oxlint-disable-next-line react/no-array-index-key -- a record is kept by its place, and never moves
          <LazyBlocked key={at} blocker={blocker} />
        ))}
    </div>
  );
}

/** Scrolls the page once to the field its address's hash names (`#field:<name>`), as soon as a view draws it. */
function useFieldSought(shown: string | null) {
  const hash = useRouterState({ select: (state) => state.location.hash });
  const page = useRef<HTMLElement>(null);
  const found = useRef<string | null>(null);
  useEffect(() => {
    if (!hash.startsWith('field:') || found.current === hash) return;
    const field = decodeURIComponent(hash.slice('field:'.length));
    const drawn = [...(page.current?.querySelectorAll<HTMLElement>('[data-view-field]') ?? [])].find(
      (at) => at.dataset.viewField === field,
    );
    if (drawn === undefined) return;
    found.current = hash;
    drawn.scrollIntoView({ block: 'start' });
  }, [hash, shown]);
  return page;
}

/**
 * The step `step` of `run`, whole, of the try its address names: its head; what it asks of a person beside a gate; its side section, with
 * its session, its gate and what comes next; its plate of what it takes and hands out, one chip shown (`?chip=`); that chip's view; and its
 * detail, folded. Its gate is held around the whole page, so what is answered in the main view is sent by the one press beside it,
 * whichever chip is shown.
 * @param props.run The run.
 * @param props.step The step, read.
 * @param props.now The instant its times are said at, else the clock, read again every 30 seconds.
 */
export function StepWhole({ run, step, now: given }: { run: RunDetail; step: StepView; now?: Date }) {
  const agents = useQuery(agentsQuery);
  const ticking = useNow(30_000);
  const now = given ?? new Date(ticking);
  const part = stepPartOf(run, step.name, now, agents.data, useUnchecked());
  const asking = useSearch({ strict: false, shouldThrow: false, select: (search: { chip?: string }) => search.chip }) ?? null;
  const asked = part.asks !== 'none' && broughtPart(broughtFacts(run, step.name)) === 'gate';
  const ins = inChipsOf(run, step);
  const handed = outChipsOf(step, part.gave);
  const outs = [...nodeChipsOf(run, step), ...handed];
  const views = viewsOf(step, part, asked);
  const outKeys = outs.map((chip) => chip.key);
  const offered = [
    ...ins.map((chip) => chip.key),
    ...outKeys,
    ...(['report', 'told', 'gate'] as const).filter((view) => views[view]).map((view) => PAGE_VIEWS[view]),
  ];
  const shown = chipShown(chipSought(asking, handed), offered, outKeys);
  const title = stepTitleOf({
    summary: step.closeout?.summary ?? null,
    message: shownMessageOf(step),
    session: sessionStandIn(run, step) !== 'none',
  });
  const current = atCurrentTry(step);
  const at = (field: string | null) => (field === null ? PAGE_VIEWS.gate : (chipHolding(outChipsOf(current, 'none'), field) ?? undefined));
  const page = useFieldSought(shown);
  return (
    <GateHeld run={run} step={step}>
      <article ref={page} data-step-page data-step-name={step.name} aria-label={step.name} className={`${FRAME_EDGE} py-5 text-on-surface`}>
        <div className={`${FRAME_AREA} flex min-w-0 flex-col gap-6`}>
          <WholeHead run={run} step={step} head={part.head} title={title} told={views.told} said={views.report} />
          <AsksBand run={run} step={step} part={part} asked={asked} />
          <div className="grid min-w-0 grid-cols-1 gap-x-10 gap-y-6 @4xl/page:grid-cols-[minmax(0,1fr)_17.5rem] @4xl/page:grid-rows-[auto_1fr]">
            <div className="min-w-0 @4xl/page:col-start-2 @4xl/page:row-span-2 @4xl/page:row-start-1">
              <WholeAside run={run} step={step} part={part} asked={asked} at={at} now={now} />
            </div>
            <div className="min-w-0 @4xl/page:col-start-1 @4xl/page:row-start-1">
              <WholePlate
                ins={ins.map((chip) => ({
                  key: chip.key,
                  name: chip.thing,
                  count: countOf(run, chip),
                  from: ins.some((other) => other !== chip && other.thing === chip.thing) ? chip.source : null,
                }))}
                outs={outs}
                shown={shown}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-10 @4xl/page:col-start-1 @4xl/page:row-start-2">
              <WholeMain run={run} step={step} part={part} title={title} ins={ins} outs={outs} shown={shown} />
              {part.detail !== 'none' && <PartDetail run={run} step={step} detail={part.detail} />}
            </div>
          </div>
        </div>
      </article>
    </GateHeld>
  );
}
