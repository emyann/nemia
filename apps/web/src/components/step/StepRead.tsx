import { Fragment, type ReactNode } from 'react';
import { Reading, ReadingLines } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { RunGone } from '@/components/run/RunGone';
import { RunTrail } from '@/components/run/RunPage';
import { Body } from '@/components/ui/ds';
import { readGone } from '@/lib/api/gone';
import { giversOf } from '@/lib/canvas';
import { titleOf } from '@/lib/factory';
import { useRunView, useStepsRead, type RunDetail, type StepView } from '@/lib/runView';

/** The step an address names: its run, its name, and whether the address is its session's page rather than its own. */
type Named = { runId: string; name: string; session?: boolean };

/** What stands where a step's page or its session's would, under where that page is; `title` is what the run is called, once it is read. */
function Stead({ runId, name, session = false, title, children }: Named & { title?: string; children: ReactNode }) {
  return (
    <div className="space-y-3 p-4">
      <RunTrail runId={runId} {...(title !== undefined && { name: title })} step={name} session={session} />
      {children}
    </div>
  );
}

/**
 * What the step's page and its session's page both stand on: the step `name` of the run `runId`, read, and handed to `children` with its
 * run. In its place, under the page's own trail: that the store has no such run, as the page loaded (`gone`, `loadRun`) or since, a run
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
      <Stead {...named}>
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
      <Stead {...named} title={titleOf(run)}>
        <RunGone run={run} />
      </Stead>
    );
  if (!step)
    return (
      <Stead {...named} title={titleOf(run)}>
        <Body size="medium" className="text-failure">
          No step '{name}' in run {run.id}.
        </Body>
      </Stead>
    );
  if (!step.read)
    return (
      <Stead {...named} title={titleOf(run)}>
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
 * That the run could not be loaded, and why, under where its page is: what the routes of a step's page and of its session's draw.
 * @param props.runId The run's id.
 * @param props.name The step's name.
 * @param props.session Whether the page is the step's session's.
 * @param props.error What the route's loader threw.
 */
export function StepLoadFailed({ error, ...named }: Named & { error: unknown }) {
  return (
    <Stead {...named}>
      <ReadTrouble what="this run" error={error} />
    </Stead>
  );
}
