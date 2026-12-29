import { useSuspenseQuery } from '@tanstack/react-query';
import { X as XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FinishedTable } from './FinishedTable';
import { FlightTable } from './FlightTable';
import { FlightGraph, RUNS_VIEWS, RunsViewSwitch, useRunsView } from './RunsFlight';
import { WaitingCard } from './WaitingCard';
import { finishedRunsQuery, openRunsQuery, type FinishedPage, type OpenRuns } from '@/lib/api/runs';
import { troubleOf } from '@/lib/api/read';
import { openRows } from '@/lib/factory';
import { trailOf } from '@/lib/finished';
import { ink } from 'ui/facts/meaning';
import { CutTag, Moving, MovingGroup, Reading } from 'ui/parts';
import { ScanLines, SectionHead, SectionTabs, SlideAlong, useArrivals, FrameGrid } from '../look';
import { Body, IconButton, Skeleton, Tag } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import { judged } from '@/lib/api/judged';
import type { RunsAt } from '@/lib/routeLoads';
import type { RunsView } from '@/lib/runsView';
import { runsTab, runsTabPressed, runsUnlabelled } from '@/lib/runsTab';
import type { RunsPlace } from '../../../contracts/runs-tab.contract.ts';

/** What passes the height left in the page down to the graph. */
const FILLS = 'flex flex-1 flex-col';

/** The page's frame, the grid's wide span over the look's ground, down the page's height where it `fills`; the top bar names it. */
function Frame({ state, fills = false, children }: { state: string; fills?: boolean; children: ReactNode }) {
  return (
    <ScanLines className={fills ? 'flex min-h-full flex-1 flex-col' : 'min-h-full'}>
      <FrameGrid span="wide" fills={fills}>
        <article data-runs-page={state} className={`flex w-full flex-col${fills ? ' flex-1' : ''}`}>
          {children}
        </article>
      </FrameGrid>
    </ScanLines>
  );
}

/**
 * The page while its two reads are on their way: the shape of what every visit draws, the two tabs over the rows of the open one, named
 * once for a screen reader. Shown at once: the router holds a pending page back a second already.
 */
export function RunsLoading() {
  return (
    <Frame state="loading">
      <Reading label="Loading the runs…" at="now" className="flex flex-col gap-3.5">
        <div className="flex gap-2.5">
          <Skeleton shape="rectangle" className="h-8 w-36" />
          <Skeleton shape="rectangle" className="h-8 w-36" />
        </div>
        <div className="flex flex-col gap-px">
          {Array.from({ length: 6 }, (_, at) => (
            <Skeleton key={at} shape="rectangle" className="h-10" />
          ))}
        </div>
      </Reading>
    </Frame>
  );
}

/**
 * The page when a read failed: that it did, and the reason as it came.
 */
export function RunsFailed({ error }: { error: unknown }) {
  return (
    <Frame state="error">
      <div role="alert" className="flex flex-col gap-1">
        <Body size="medium" className={`m-0 ${ink.failure}`}>
          The runs could not be loaded.
        </Body>
        <Body size="small" data-error-reason className="m-0 break-words">
          {troubleOf(error).words}
        </Body>
      </div>
    </Frame>
  );
}

/**
 * The label the page is filtered by, on a small tag, wrapping where the room runs out or, `cut`, on one line and whole on hover, with a
 * cross that clears it. The cross goes with the tag, so the focus moves to the open tab beside it.
 */
function LabelledBy({ label, cut, onClear }: { label: string; cut: boolean; onClear: () => void }) {
  return (
    <div
      data-labelled={label}
      className={cn('flex min-h-8 min-w-0 items-center gap-1', cut && '[&_[data-cut-shape]]:min-w-0 [&_[data-cut-tag]]:min-w-0')}
    >
      <CutTag>
        <Tag
          variant="tonal"
          color="secondary"
          title={cut ? label : undefined}
          className={cut ? 'block min-w-0 shrink truncate leading-6' : 'h-auto min-h-6 shrink py-1 break-all whitespace-normal'}
        >
          {label}
        </Tag>
      </CutTag>
      <IconButton
        variant="standard"
        size="xsmall"
        icon={XIcon}
        aria-label="Clear the label filter"
        className="shrink-0"
        onPress={({ target }) => {
          target.closest('[data-slot="tabs"]')?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
          onClear();
        }}
      />
    </div>
  );
}

/** What a section says when it holds nothing. */
function Nothing({ children }: { children: string }) {
  return (
    <Body size="medium" data-nothing className="m-0">
      {children}
    </Body>
  );
}

/** What the two tabs draw: the page's reads and place, and whether In flight is read as a graph. */
type RunsTabsProps = Parameters<typeof RunsPage>[0] & {
  open: OpenRuns;
  finished: FinishedPage;
  view: RunsView;
  onView: (view: RunsView) => void;
  graph: boolean;
};

/**
 * The page's two tabs in one place. On a factory's page a switch beside them reads In flight as a graph instead of a table
 * (`FlightGraph`); its tools stand at the row's end, the label's tag before them where the room is wide, on a line of its own under them
 * where it is not, so clearing it moves neither.
 */
function RunsTabs({ at, onMove, open, finished, view, onView, graph }: RunsTabsProps) {
  const asOf = new Date(open.asOf);
  const { counts } = open;
  const among = openRows(open).filter((run) => judged(run));
  const flying = [...open.inFlight, ...open.onParts];
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const labelled = (
    <MovingGroup>
      {at.l !== undefined && (
        <Moving key="label" moved="card" className="min-w-0">
          <LabelledBy label={at.l} cut={graph} onClear={() => onMove(runsUnlabelled(at))} />
        </Moving>
      )}
    </MovingGroup>
  );
  return (
    <SectionTabs
      label="Runs"
      open={runsTab(at)}
      onOpen={(next) => onMove(runsTabPressed(at, next))}
      fills={graph}
      beside={at.factory !== undefined && runsTab(at) === 'in-flight' ? <RunsViewSwitch view={view} onView={onView} /> : undefined}
      end={
        graph ? (
          <div className="flex min-w-0 flex-auto flex-wrap items-center justify-end gap-x-4 gap-y-3">
            <div className="order-last flex w-full overflow-hidden @5xl/page:order-first @5xl/page:w-0 @5xl/page:grow @5xl/page:justify-end">
              {labelled}
            </div>
            <div ref={setTools} className="w-full min-w-0 @5xl/page:w-auto" />
          </div>
        ) : (
          labelled
        )
      }
      tabs={[
        {
          id: 'in-flight',
          count: counts.inFlight + counts.onParts,
          word: 'In flight',
          content: (
            <section data-section="in-flight" className={graph ? FILLS : undefined}>
              <SlideAlong at={graph ? 'graph' : 'list'} strip={RUNS_VIEWS} className={graph ? FILLS : undefined}>
                {graph && <FlightGraph open={openRows(open)} asOf={asOf} tools={tools} />}
                {!graph && flying.length === 0 && <Nothing>Nothing is in flight.</Nothing>}
                {!graph && flying.length > 0 && <FlightTable runs={flying} among={among} asOf={asOf} label="Runs in flight" />}
              </SlideAlong>
            </section>
          ),
        },
        {
          id: 'finished',
          count: counts.finished,
          word: 'Finished',
          content: (
            <section data-section="finished">
              {finished.total === 0 && finished.runs.length === 0 ? (
                <Nothing>No run has finished yet.</Nothing>
              ) : (
                <FinishedTable page={finished} trail={trailOf(at)} />
              )}
            </section>
          ),
        },
      ]}
    />
  );
}

/**
 * The runs, by two reads the api filters by the address' factory and label: what waits on a person, a card a run and never a row, drawn
 * only where a run waits; then two tabs in one place, each a count chip saying the api's own count. In flight is a quiet table, each row
 * saying how many of the page's open runs wait on it, the runs open on the runs they started last, each saying how many of its parts are
 * done and naming one that needs the person, which is counted where that run is and not here. Finished is one page of the finished runs,
 * the one the address' trail leads to, newest finished first. The address says which tab is open, and `onMove` is told the place a
 * press on a tab, or on the label tag's cross, leads to. Every time on the page is a fact to the minute, said against the instant its
 * answer was read at: nothing here counts by itself. A factory's page may read In flight as a graph, filling the height
 * left, kept for that factory in this browser (`useRunsView`).
 */
export function RunsPage({ at, onMove }: { at: RunsAt; onMove: (place: RunsPlace) => void }) {
  const { data: open } = useSuspenseQuery(openRunsQuery(at.factory, at.l));
  const trail = trailOf(at);
  const { data: finished } = useSuspenseQuery(finishedRunsQuery(at.factory, trail, at.l));
  const asOf = new Date(open.asOf);
  const { counts } = open;
  const view = `${at.factory ?? ''}|${at.l ?? ''}`;
  const arrives = useArrivals(
    open.waiting.map((run) => run.id),
    view,
  );
  const among = openRows(open).filter((run) => judged(run));
  const [shown, onShown] = useRunsView(at.factory);
  const graph = runsTab(at) === 'in-flight' && shown === 'graph' && openRows(open).length > 0;
  return (
    <Frame state="loaded" fills={graph}>
      <MovingGroup view={view}>
        {open.waiting.length > 0 && (
          <Moving key="waiting" moved="row">
            <section data-section="waiting" className="flex flex-col gap-3.5 pb-10">
              <SectionHead count={counts.waiting} word="Waiting on you" tone="yours" />
              <div data-cards className="grid grid-cols-1 gap-4 @5xl/page:grid-cols-2">
                <MovingGroup>
                  {open.waiting.map((run) => (
                    <Moving key={run.id} moved="card" data-arrives={arrives(run.id) ? '' : undefined} className="grid min-w-0">
                      <WaitingCard run={run} among={among} asOf={asOf} />
                    </Moving>
                  ))}
                </MovingGroup>
              </div>
            </section>
          </Moving>
        )}
      </MovingGroup>
      <RunsTabs at={at} onMove={onMove} open={open} finished={finished} view={shown} onView={onShown} graph={graph} />
    </Frame>
  );
}
