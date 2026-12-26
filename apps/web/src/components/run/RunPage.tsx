import { RunGone } from './RunGone';
import { RunHeader } from './RunHeader';
import { RunAsk } from './RunAsk';
import { RunJoin } from './RunJoin';
import { RunAtRest } from './RunAtRest';
import { StepRows } from './StepRows';
import { Receipts } from './Receipts';
import { FirstHint } from '../welcome/FirstHint';
import { readGone } from '@/lib/api/gone';
import { useChosenTries, useRunView, type RunDetail } from '@/lib/runView';
import { titleOf } from '@/lib/factory';
import { factoryLevel, runLevel, runsLevel, stepLevel, Trail } from '../nav/Trail';
import { seatFactory } from '../nav/nav';
import { useSeat } from '../nav/useSeat';
import { GraphMark, pressStep } from '../look';
import { takenRoutes } from '@/lib/routing';
import { useBar } from '@/lib/useBar';

/**
 * The page of a run, or, when the store has no run of its id as the page loads (`loadRun`), the words that say so, by its id: the
 * address of a run removed, or of none.
 */
export function RunPage({ runId, gone }: { runId: string; gone: boolean }) {
  if (gone) {
    return (
      <div className="space-y-3">
        <RunTrail runId={runId} />
        <RunGone id={runId} />
      </div>
    );
  }
  return <RunRead runId={runId} />;
}

/**
 * The page of the run `runId`, keyed by run, so where the nodes were dragged belongs to the run they were on. A run removed
 * while the page is open is said to be gone: the query keeps its last read, which is not drawn as if the run were still there.
 */
function RunRead({ runId }: { runId: string }) {
  const { view: run, error } = useRunView(runId);
  if (readGone(error)) {
    return (
      <div className="space-y-3">
        <RunTrail runId={runId} name={titleOf(run)} />
        <RunGone run={run} />
      </div>
    );
  }
  return <RunOverview key={run.id} run={run} />;
}

/**
 * One run at one height, top to bottom: its head — title, where it stands, menu, the result said once, what was asked, its two figures
 * (`RunHeader`); the one framed ask where it waits on a person (`RunAsk`); its graph at M, a step pressed on it shown in the frame's bar
 * with its handoffs drawn; the step list beside the panel at rest where there is room, under it where there is not (`StepRows`,
 * `RunAtRest`); and its receipts as links (`Receipts`). Where it is the welcome's first card's run, the hint of the beat it stands at
 * is drawn where that beat is (`FirstHint`): the gate's over the head, the card's under it, the steps' over the graph and succeeded's
 * under it.
 */
export function RunOverview({ run }: { run: RunDetail }) {
  const bar = useBar();
  const picked = bar.open?.kind === 'step' && bar.open.run === run.id ? bar.open.step : null;
  const named = new Map(run.steps.map((s) => [s.name, { agent: s.spec?.agent ?? null, said: '' }]));
  return (
    <article className="space-y-6">
      <RunTrail runId={run.id} name={titleOf(run)} />

      <FirstHint run={run} beat="gate" />

      <RunHeader run={run} />

      <FirstHint run={run} beat="card" />

      <RunAsk run={run} />

      <RunJoin run={run} />

      <FirstHint run={run} beat="steps" />

      <section aria-label="The run's steps as a graph" data-run-graph>
        <GraphMark
          size="m"
          fit
          run={{ ...run, taken: takenRoutes(run.steps) }}
          named={named}
          picked={picked}
          wrap={pressStep((step) => bar.toggle({ kind: 'step', run: run.id, step }), picked)}
        />
      </section>

      <FirstHint run={run} beat="succeeded" />

      <div className="grid items-start gap-6 @3xl/page:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <StepRows run={run} />
        <RunAtRest run={run} />
      </div>

      <Receipts run={run} />
    </article>
  );
}

/**
 * Where a run's page, or one of its steps', is: its factory where the page sits under one, the runs, the run `runId` by its `name` (its
 * id while it is still read, or where it is gone), and the `step` whose page this is, none on the run's own; or, on the page of that step's
 * `session`, the step, its link keeping the try the address shows, and the session last.
 */
export function RunTrail({
  runId,
  name = runId,
  step,
  session = false,
}: {
  runId: string;
  name?: string;
  step?: string;
  session?: boolean;
}) {
  const factory = seatFactory(useSeat());
  const tries = useChosenTries();
  return (
    <Trail
      levels={[
        ...factoryLevel(factory),
        runsLevel(factory),
        step === undefined ? { name } : runLevel(factory, runId, name),
        ...(step === undefined ? [] : session ? [stepLevel(factory, runId, step, tries), { name: 'Session' }] : [{ name: step }]),
      ]}
    />
  );
}
