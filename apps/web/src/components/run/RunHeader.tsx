/**
 * A run's head, on its page: its title, where it stands and its menu; where it runs (`RunMeta`, no labels: they and the card are the
 * menu's); the result said once (`RunLine`); what was asked of it, dim; its two figures — Took, the one duration from the clock with the
 * larger wait it names, and Cost against the steps' caps, or that none is set — and the extras, each drawn only where it is filled: the
 * warning, the kinds it is behind on, the runs it waits on and its hold, what its setup or its teardown still owes (`RunOwes`), who has it
 * in hand, the run that started it.
 */
import { useRef } from 'react';
import { clockBreakdown, costBreakdown } from '@/lib/breakdown';
import { working } from '@/lib/atWork';
import { spentTitle } from '@/lib/cost';
import { durationWords } from '@/lib/duration';
import { clockCounts, inFlight, runClock, standingOf, titleOf } from '@/lib/factory';
import { container } from 'ui/facts/meaning';
import { budgetWord } from 'ui/facts/money';
import { askedOf, costCaps, tookOf } from '@/lib/runOverview';
import type { RunDetail } from '@/lib/runView';
import { whenWords } from '@/lib/runWords';
import { useNow } from 'ui/parts';
import { cn } from '@/lib/utils';
import { ENDED, STANDING } from '@/lib/words';
import { AssigneeLine, RunMeta, StatTile, TextLink, Travelled } from '../look';
import { KindsBehind } from './KindsBehind';
import { RunLine } from './RunLine';
import { RunMenu } from './RunMenu';
import { RunOwes } from './RunOwes';
import { RunWait } from './RunWait';
import { WaitFixes } from '../gate/StepFixes';
import { Body, Label, Title } from 'ui/ds';
import { focusRing } from 'ui/ds/utils';

/**
 * The hue of where a run stands (`standingOf`): waiting, running, finished, or cancelled; a running one is alive only while a step is
 * `atWork`.
 */
const standingHue = (standing: string, atWork: boolean) => {
  if (standing === STANDING.waiting) return 'yours';
  if (standing === STANDING.running) return atWork ? 'alive' : 'grey';
  return standing === STANDING.joining || standing === ENDED.cancelled.word ? 'grey' : 'sage';
};

/** The run's two figures: what it took, with the larger wait it names, and what it cost against the caps of its steps. */
function Figures({ run }: { run: RunDetail }) {
  const finished = !inFlight(run);
  const now = useNow(clockCounts(run, finished) ? 1_000 : 30_000);
  const clock = runClock(run, now, finished);
  const asOf = new Date(now);
  const wait = run.clock ? tookOf(run.clock) : null;
  const caps = costCaps(run);
  return (
    <div data-figures className="flex flex-wrap items-start gap-x-6 gap-y-3">
      <span data-run-took title={clock.title} className="flex flex-col gap-1">
        <StatTile
          hue="grey"
          label="Took"
          value={clock.words.replace(/^took /, '')}
          breakdown={run.clock ? clockBreakdown(run.clock, clock.words, `from ${whenWords(new Date(run.createdAt), asOf)}`) : null}
        />
        {wait && (
          <Body size="small" colorRole="on-surface-variant" data-took-wait={wait.on}>
            {wait.on === 'person' ? 'waited on you' : 'queued for a slot'} {durationWords(wait.ms, 'minute')}
          </Body>
        )}
      </span>
      <span data-run-cost title={run.cost ? spentTitle(run.cost) : undefined} className="flex flex-col gap-1">
        <StatTile
          hue="ink"
          label="Cost"
          value={run.cost?.said ?? 'none'}
          breakdown={run.cost && run.stepCosts ? costBreakdown(run.cost, run.stepCosts) : null}
        />
        <Body size="small" colorRole="on-surface-variant" data-cost-caps={caps === null ? 'none' : 'set'}>
          {caps === null ? 'no caps set' : `of ${budgetWord(caps)} in caps`}
        </Body>
      </span>
    </div>
  );
}

/** The run that started this one, and the node it started it at. */
function StartedBy({ run }: { run: RunDetail }) {
  const by = run.startedBy;
  if (!by) return null;
  return (
    <Body size="medium" data-started-by={by.run}>
      <span className="text-on-surface-variant">Started by </span>
      <TextLink to="/runs/$runId" params={{ runId: by.run }} title={`The run ${by.run}`}>
        {by.run}
      </TextLink>
      <span className="text-on-surface-variant">, at its step </span>
      <span className="font-mono">{by.node}</span>
      {by.part !== undefined && (
        <>
          <span className="text-on-surface-variant">, as its part </span>
          <span className="font-mono" data-started-part={by.part}>
            {by.part}
          </span>
        </>
      )}
    </Body>
  );
}

/** The head of the run `run`'s page, which the card that started it becomes where its start opened the page (`Travelled`). */
export function RunHeader({ run }: { run: RunDetail }) {
  const standing = standingOf(run);
  const atWork = run.steps.some((step) => working(run, step));
  const asked = askedOf(run.brief);
  const title = useRef<HTMLElement>(null);
  return (
    <Travelled as="header" run={run.id} data-run-header className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Title
            ref={title}
            size="large"
            component="h1"
            tabIndex={-1}
            data-run-title
            className={focusRing({ className: 'm-0 min-w-0 font-title-large break-words' })}
          >
            {titleOf(run)}
          </Title>
          <Label
            size="medium"
            component="span"
            data-run-state={standing}
            className={cn('px-2 py-0.5', container[standingHue(standing, atWork)])}
          >
            {standing}
          </Label>
        </div>
        <RunMenu run={run} />
      </div>
      <RunMeta run={run} workflowPage={run.workflowPage} whole labels={false} />
      <RunLine run={run} />
      {asked !== null && (
        <Body size="medium" colorRole="on-surface-variant" data-run-asked className="line-clamp-2 break-words">
          <span className="font-medium">Asked: </span>
          {asked}
        </Body>
      )}
      <Figures run={run} />
      {run.warning && (
        <Body size="medium" data-run-warning className="border border-outline px-3 py-2">
          {run.warning}
        </Body>
      )}
      <KindsBehind run={run} />
      {run.waiting && (
        <RunWait label="Waiting on runs" wait={run.waiting}>
          <WaitFixes runId={run.id} of="waiting" wait={run.waiting} />
        </RunWait>
      )}
      {run.holding && (
        <RunWait label="Held" wait={run.holding} actor={run.holding.actor}>
          <WaitFixes runId={run.id} of="holding" wait={run.holding} />
        </RunWait>
      )}
      <RunOwes key={run.id} run={run} onEmptied={() => title.current?.focus()} />
      {run.assignee && <AssigneeLine assignee={run.assignee} />}
      <StartedBy run={run} />
    </Travelled>
  );
}
