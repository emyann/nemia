/**
 * What the frame's side sheet shows (`FrameSheet`) where the address names a bar, read from the address (`useBar`): nothing while it is
 * closed, else the bar for the thing it names, drawn afresh for each thing, or for each run for its steps.
 */
import { lazy, Suspense } from 'react';
import { barValue } from '@/lib/bar';
import type { FeedStatus } from '@/lib/feedStatus';
import { useBar } from '@/lib/useBar';
import { GaugesBar } from '../frame/GaugesBar';
import { SheetReading } from '../frame/SheetReading';
import { StartBar } from './FactoryStart';

const RunBar = lazy(() => import('../run/RunBar').then((m) => ({ default: m.RunBar })));
const SpecBar = lazy(() => import('../step/SpecBar').then((m) => ({ default: m.SpecBar })));
const StepBar = lazy(() => import('../step/StepBar').then((m) => ({ default: m.StepBar })));
const TokenBar = lazy(() => import('../token/TokenBar').then((m) => ({ default: m.TokenBar })));
const NewTokenBar = lazy(() => import('../token/NewToken').then((m) => ({ default: m.NewTokenBar })));
const WaitingBar = lazy(() => import('../run/WaitingBar').then((m) => ({ default: m.WaitingBar })));

/**
 * The bar the address opens, keyed by what it shows, so a switch to another thing starts from nothing; none while it is closed. A step's
 * is keyed by its run alone, so a switch to another step of the run keeps the tab a person picked. The gauges say `feed`, the workflow
 * feed's state. A bar's code is loaded when it first opens, the shape of a panel standing meanwhile, so no page's first load holds a
 * run's parts it does not draw; the gauges are the frame's own and light, and the start's bar is in the entry beside the button that
 * opens it (`RunsStart`).
 */
export function OpenBar({ feed }: { feed: FeedStatus }) {
  const { open } = useBar();
  if (!open) return null;
  return (
    <Suspense fallback={<SheetReading label="Reading panel…" />}>
      <Chosen open={open} feed={feed} />
    </Suspense>
  );
}

/** The body of the bar `open` names. */
function Chosen({ open, feed }: { open: NonNullable<ReturnType<typeof useBar>['open']>; feed: FeedStatus }) {
  switch (open.kind) {
    case 'start':
      return <StartBar key={barValue(open)} factory={open.factory} workflow={open.workflow} />;
    case 'step':
      return <StepBar key={`step:${open.run}`} run={open.run} step={open.step} />;
    case 'run':
      return <RunBar key={barValue(open)} run={open.run} />;
    case 'spec':
      return <SpecBar key={barValue(open)} from={open.from} workflow={open.workflow} step={open.step} />;
    case 'gauges':
      return <GaugesBar feed={feed} />;
    case 'waiting':
      return <WaitingBar />;
    case 'token':
      return <TokenBar key={barValue(open)} name={open.name} />;
    case 'newToken':
      return <NewTokenBar />;
  }
}
