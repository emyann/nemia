import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRouterState } from '@tanstack/react-router';
import { CutButton } from '@/components/look';
import { RunTrail } from '@/components/run/RunPage';
import { StepPart } from '@/components/step/part/StepPart';
import { StepRead } from '@/components/step/StepRead';
import { Title } from '@/components/ui/ds';
import { agentsQuery } from '@/lib/api/agents';
import { titleOf } from '@/lib/factory';
import { sessionLink } from '@/lib/factoryAddress';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { sessionStandIn } from '@/lib/sessionStand';
import { SAID_ANCHOR } from '@/lib/stepPart';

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

/**
 * The step `step` of `run`, whole: its header — where it is (`RunTrail`), its name and, where it runs a session (`sessionStandIn`), the
 * way to it — then its part (`StepPart` at L, its Debug in its detail), which the page's column scrolls. Reached at what it said
 * (`SAID_ANCHOR`, where its session's closeout leads), it is scrolled there once drawn: the router looks for the anchor before the step is
 * read.
 * @param props.run The run.
 * @param props.step The step, read.
 */
export function StepWhole({ run, step }: { run: RunDetail; step: StepView }) {
  const agents = useQuery(agentsQuery);
  const tries = useChosenTries();
  const hash = useRouterState({ select: (state) => state.location.hash });
  useEffect(() => {
    if (hash === SAID_ANCHOR) document.getElementById(SAID_ANCHOR)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  return (
    <>
      <header aria-label="The step" className="shrink-0 space-y-1 border-b px-4 py-3">
        <RunTrail runId={run.id} name={titleOf(run)} step={step.name} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Title size="medium" component="h1" className="min-w-0 break-words">
            {step.name}
          </Title>
          {sessionStandIn(run, step) !== 'none' && (
            <CutButton quiet className="ml-auto" {...sessionLink(run.factory, run.id, step.name, tries)}>
              Open the session
            </CutButton>
          )}
        </div>
      </header>
      <div className="mx-auto w-full max-w-3xl px-4 pt-3 pb-4">
        <h2 className="sr-only">Its work</h2>
        <StepPart view={run} step={step.name} size="L" agents={agents.data} here />
      </div>
    </>
  );
}
