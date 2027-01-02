import { Fragment, type ReactNode } from 'react';
import { Reading, ReadingLines } from 'ui/parts';
import { ReadTrouble, RunGone } from '@/components/look';
import { Body } from 'ui/ds';
import { FRAME_AREA, FRAME_EDGE } from '@/lib/classes';
import { readGone } from '@/lib/api/gone';
import { giversOf } from '@/lib/canvas';
import { useRunView, useStepsRead, type RunDetail, type StepView } from '@/lib/runView';

/** The step an address names: its run, its name, and whether the address is its session's page rather than its own. */
type Named = { runId: string; name: string; session?: boolean };

/** What stands where a step's page or its session's would: from the frame's left edge, where either of them starts. */
function Stead({ children }: { children: ReactNode }) {
  return (
    <div className={`${FRAME_EDGE} py-5`}>
      <div className={FRAME_AREA}>{children}</div>
    </div>
  );
}

/**
 * What the step's page and its session's page both stand on: the step `name` of the run `runId`, read, and handed to `children` with its
 * run. In its place: that the store has no such run, as the page loaded (`gone`, `loadRun`) or since, a run
 * removed while the page is open; that the run has no such step; that its read failed; or that it is still being read. What is drawn is
 * keyed by run and step, so one step's page never stands in for another's while that one is read.
 * @param props.runId The run's id.
 * @param props.name The step's name.
 * @param props.gone Whether the store had no such run as the page loaded.
 * @param props.session Whether the page is the step's session's, which reads the step alone; the step's own reads what hands to it too.
 * @param props.children Draws the page, given the run and the step, read.
 */
export function StepRead({ gone, children, ...named }: Named & { gone: boolean; children: (run: RunDetail, step: StepView) => ReactNode }) {
  if (gone)
    return (
      <Stead>
        <RunGone id={named.runId} />
      </Stead>
    );
  return <Read {...named}>{children}</Read>;
}

/** The step of a run the store has: see `StepRead`. */
function Read({ children, ...named }: Named & { children: (run: RunDetail, step: StepView) => ReactNode }) {
  const { runId, name, session = false } = named;
  const { view: plain, error } = useRunView(runId);
  const read = useStepsRead(runId, plain, session ? [name] : [name, ...giversOf(plain, name)]);
  const run = read.view ?? plain;
  const step = run.steps.find((s) => s.name === name);
  if (readGone(error))
    return (
      <Stead>
        <RunGone run={run} />
      </Stead>
    );
  if (!step)
    return (
      <Stead>
        <Body size="medium" className="text-failure">
          No step '{name}' in run {run.id}.
        </Body>
      </Stead>
    );
  if (!step.read)
    return (
      <Stead>
        {read.error ? (
          <ReadTrouble what={`the step ${name}`} error={read.error} />
        ) : (
          <Reading label="Reading the step…" className="flex flex-col gap-4">
            <Body size="medium" component="div" className="contents">
              <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} />
            </Body>
          </Reading>
        )}
      </Stead>
    );
  return <Fragment key={`${run.id}/${step.name}`}>{children(run, step)}</Fragment>;
}

/**
 * That the run could not be loaded, and why: what the routes of a step's page and of its session's draw.
 * @param props.error What the route's loader threw.
 */
export function StepLoadFailed({ error }: { error: unknown }) {
  return (
    <Stead>
      <ReadTrouble what="this run" error={error} />
    </Stead>
  );
}
