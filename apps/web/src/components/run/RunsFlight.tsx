import { List, Workflow } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import type { UnjudgedRun } from '@/lib/api/judged';
import type { GraphRun } from '@/lib/runsGraph';
import { keepRunsView, readRunsView, type RunsView } from '@/lib/runsView';
import { Skeleton } from 'ui/ds';
import { Choice, ChoiceGroup, Reading } from 'ui/parts';

/** The graph, whose drawing and layout load only once it is opened. */
const RunsGraph = lazy(() => import('./RunsGraph').then((module) => ({ default: module.RunsGraph })));

/** The two views, in the order the switch gives them. */
export const RUNS_VIEWS = ['list', 'graph'] as const satisfies readonly RunsView[];

/**
 * How the runs in flight of `factory` are read, kept in this browser for each factory, and what picks another; always the list where the
 * page is no factory's.
 * @param factory The factory whose runs the page shows, or undefined for every factory's.
 */
export function useRunsView(factory: string | undefined) {
  const read = (of: string | undefined) => ({ of, view: of === undefined ? 'list' : readRunsView(of) });
  const [picked, setPicked] = useState(() => read(factory));
  const now = picked.of === factory ? picked : read(factory);
  if (now !== picked) setPicked(now);
  const pick = (view: RunsView) => {
    if (factory !== undefined) keepRunsView(factory, view);
    setPicked({ of: factory, view });
  };
  return [now.view, pick] as const;
}

/** The choice between the list and the graph, beside the tabs. */
export function RunsViewSwitch({ view, onView }: { view: RunsView; onView: (view: RunsView) => void }) {
  return (
    <ChoiceGroup aria-label="View" value={view} onChange={onView} className="-my-1">
      <Choice id="list" icon={List}>
        List
      </Choice>
      <Choice id="graph" icon={Workflow}>
        Graph
      </Choice>
    </ChoiceGroup>
  );
}

/** The graph of the open runs, a plain shape in its place while its code is on its way. */
export function FlightGraph({ open, asOf, tools }: { open: ReadonlyArray<GraphRun | UnjudgedRun>; asOf: Date; tools: Element | null }) {
  return (
    <Suspense
      fallback={
        <Reading label="Loading the graph…" className="flex min-h-[26rem] flex-1 flex-col">
          <Skeleton shape="rectangle" className="flex-1" />
        </Reading>
      }
    >
      <RunsGraph open={open} asOf={asOf} tools={tools} />
    </Suspense>
  );
}
