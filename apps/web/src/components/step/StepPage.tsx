import { useEffect, useRef } from 'react';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { StepRead } from '@/components/step/StepRead';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';
import type { RunDetail, StepView } from '@/lib/runView';
import { headOf } from '@/lib/stepPart';
import { Answered } from '../gate/Ask';
import { GateHeld } from '../gate/GateHeld';
import { PartDetail } from './part/PartDetail';
import { AsksBand } from './whole/AsksBand';
import { linksOf } from '@/components/look';
import { useAnswered } from './useAnswered';
import { useWhole } from './whole/useWhole';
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
 * whichever chip is shown; where the page is one column, that press comes after what it answers.
 * @param props.run The run.
 * @param props.step The step, read.
 * @param props.now The instant its times are said at, else the clock, read again every 30 seconds.
 */
export function StepWhole({ run, step, now: given }: { run: RunDetail; step: StepView; now?: Date }) {
  const navigate = useNavigate();
  const asking = useSearch({ strict: false, shouldThrow: false, select: (search: { chip?: string }) => search.chip }) ?? null;
  const { now, part, asked, title, ins, outs, views, plate, shown, chipOf } = useWhole(run, step, asking, given);
  const way = linksOf(step.name);
  const page = useFieldSought(shown);
  const answered = useAnswered(run, step.name);
  const head = headOf({ run: answered.shown, step: step.name, detail: run, now });
  const side = (
    <div key="side" className="min-w-0 @4xl/page:col-start-2 @4xl/page:row-span-2 @4xl/page:row-start-1">
      <WholeAside run={run} step={step} part={part} asked={asked} chipOf={chipOf} way={way} now={now} />
    </div>
  );
  return (
    <Answered.Provider value={answered.onAnswered}>
      <GateHeld run={run} step={step}>
        <article
          ref={page}
          data-step-page
          data-step-whole
          data-step-name={step.name}
          aria-label={step.name}
          className={`${FRAME_EDGE} py-5 text-on-surface`}
        >
          <div className={`${FRAME_AREA} flex min-w-0 flex-col gap-6`}>
            <WholeHead
              run={run}
              step={step}
              head={head}
              title={title}
              told={views.told}
              said={views.report}
              fields={views.fields}
              way={way}
            />
            <AsksBand run={run} step={step} part={part} asked={asked} />
            <div className="grid min-w-0 grid-cols-1 gap-x-10 gap-y-6 @4xl/page:grid-cols-[minmax(0,1fr)_17.5rem] @4xl/page:grid-rows-[auto_1fr]">
              {!asked && side}
              <div key="plate" className="min-w-0 @4xl/page:col-start-1 @4xl/page:row-start-1">
                <WholePlate ins={plate} outs={outs} shown={shown} onShow={(chip) => void navigate(way.to(chip))} />
              </div>
              <div key="main" className="flex min-w-0 flex-col gap-10 @4xl/page:col-start-1 @4xl/page:row-start-2">
                <WholeMain run={run} step={step} part={part} title={title} ins={ins} outs={outs} shown={shown} opens={null} way={way} />
                {part.detail !== 'none' && <PartDetail run={run} step={step} detail={part.detail} />}
              </div>
              {asked && side}
            </div>
          </div>
        </article>
      </GateHeld>
    </Answered.Provider>
  );
}
