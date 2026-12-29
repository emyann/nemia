/**
 * What the frame's side sheet shows (`FrameSheet`) where the address names a bar, read from the address (`useBar`): nothing while it is
 * closed, else the bar for the thing it names, drawn afresh for each thing, or for each run for its steps.
 */
import { Suspense } from 'react';
import { barValue } from '@/lib/bar';
import type { FeedStatus } from '@/lib/feedStatus';
import { useBar } from '@/lib/useBar';
import { loadedLater } from '../frame/loadedLater';
import { SheetReading } from '../frame/SheetReading';

const GaugesBar = loadedLater(() => import('../frame/GaugesBar').then((m) => m.GaugesBar));
const StartBar = loadedLater(() => import('./FactoryStart').then((m) => m.StartBar));
const RunBar = loadedLater(() => import('../run/RunBar').then((m) => m.RunBar));
const SpecBar = loadedLater(() => import('../step/SpecBar').then((m) => m.SpecBar));
const StepBar = loadedLater(() => import('../step/StepBar').then((m) => m.StepBar));
const TokenBar = loadedLater(() => import('../token/TokenBar').then((m) => m.TokenBar));
const NewTokenBar = loadedLater(() => import('../token/NewToken').then((m) => m.NewTokenBar));

/**
 * The bar the address opens, keyed by what it shows, so a switch to another thing starts from nothing; none while it is closed. A step's
 * is keyed by its run alone, and draws its panel afresh for each step itself. The gauges say `feed`, the workflow
 * feed's state. A bar's code is loaded when it first opens, the shape of a panel standing meanwhile, so no page's first load holds a
 * bar it does not draw.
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
    case 'token':
      return <TokenBar key={barValue(open)} name={open.name} />;
    case 'newToken':
      return <NewTokenBar />;
  }
}
