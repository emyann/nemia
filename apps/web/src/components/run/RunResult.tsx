/**
 * The ask and the result, side by side on a run's page: what was asked of the run (its brief, and the inbox card it was started from),
 * and what it gave — what the graph's final steps gave, read from the graph and never from a step's name (`resultOf`) — or until they
 * have, where the run stands, linked to the step that says it; or, for a run called off or ended before they gave, that it ended — a
 * step that failed still saying why.
 */
import { stepAnchor } from '@/lib/asks';
import { ink, type Hue } from '@/lib/meaning';
import { resultOf, resultStepsOf, runEndOf } from '@/lib/runResult';
import { routedOf } from '@/lib/routing';
import type { RunDetail, StepView } from '@/lib/runView';
import { stepPartOf } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { ENDED, PERSON } from '@/lib/words';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import { runObjectQuery } from '@/lib/api/run';
import { TextLink } from '../look';
import { Markdown } from '../markdown/Markdown';
import { PartGave } from '../step/part/PartGave';
import { Body, Label } from '@/components/ui/ds';

/** Where the run stands, until its final steps have given. */
type Why = Extract<ReturnType<typeof resultOf>, { kind: 'stands' }>['why'];

/** How the box says where the run stands, in the rail's words (`PERSON`), and its hue: waiting, failed, working, pending. */
const STANDS: Record<Why, { words: string; hue: Hue }> = {
  yours: { words: PERSON['awaiting-approval'].rail, hue: 'yours' },
  failed: { words: PERSON.failed.rail, hue: 'failure' },
  working: { words: PERSON.working.rail, hue: 'alive' },
  paused: { words: PERSON.paused.rail, hue: 'grey' },
  toCome: { words: PERSON.waiting.rail, hue: 'grey' },
};

/** A link to the part of the step `step` on the run's page. */
function ToPart({ run, step }: { run: string; step: string }) {
  return (
    <TextLink to="/runs/$runId" params={{ runId: run }} hash={stepAnchor(step)} data-result-step={step} className="font-mono">
      {step}
    </TextLink>
  );
}

/** One run a node started for a part of its list: its part, linked to it, and the phase the run read stands at, once read. */
function PartRun({ part, run }: { part: string; run: string }) {
  const read = useQuery(runObjectQuery(run));
  return (
    <Body size="medium" component="li" data-result-part={part} className="flex gap-2">
      <span className="font-mono">{part}</span>
      <TextLink to="/runs/$runId" params={{ runId: run }} title={`The run ${run}, started for the part ${part}`}>
        {run}
      </TextLink>
      {read.data && (
        <span data-result-part-phase={read.data.status.phase} className="text-on-surface-variant">
          {read.data.status.phase}
        </span>
      )}
    </Body>
  );
}

/** What a node that runs no session did: the run a workflow node started, linked, or the route a condition took, as its sentence says. */
function Routed({ message, sent }: { message: string; sent: StepView['sent'] | null }) {
  const routed = routedOf(message);
  if (sent && 'runs' in sent)
    return (
      <div data-result-sent={sent.runs.map((r) => r.run).join(' ')} className="space-y-1">
        <Body size="medium">
          <span className="text-on-surface-variant">started </span>
          {sent.runs.length} {sent.runs.length === 1 ? 'run' : 'runs'}
        </Body>
        <ul className="space-y-1">
          {sent.runs.map((r) => (
            <PartRun key={r.part} part={r.part} run={r.run} />
          ))}
        </ul>
      </div>
    );
  if (sent && 'run' in sent)
    return (
      <Body size="medium" data-result-sent={sent.run}>
        <span className="text-on-surface-variant">started </span>
        <TextLink to="/runs/$runId" params={{ runId: sent.run }} title={`The run ${sent.run}, which this node started`}>
          {sent.run}
        </TextLink>
      </Body>
    );
  if (sent && 'cards' in sent)
    return (
      <div data-result-sent={sent.cards.map((c) => c.card).join(' ')} className="space-y-1">
        <Body size="medium">
          <span className="text-on-surface-variant">acted on </span>
          {sent.cards.length} {sent.cards.length === 1 ? 'card' : 'cards'}
        </Body>
        <ul className="space-y-1">
          {sent.cards.map((c) => (
            <Body
              key={c.card}
              component="li"
              size="small"
              className="flex min-w-0 flex-wrap gap-x-2 font-mono"
              title={`${c.card}: ${c.act}`}
            >
              <span className="min-w-0 truncate">{c.card}</span>
              <span className="text-on-surface-variant">{c.act}</span>
            </Body>
          ))}
        </ul>
      </div>
    );
  if (sent)
    return (
      <Body size="medium" data-result-sent={sent.card}>
        <span className="text-on-surface-variant">sent </span>
        <TextLink to="/inbox/$name" params={{ name: sent.card }} title={`The card ${sent.card}`}>
          {sent.card}
        </TextLink>
      </Body>
    );
  if (routed?.kind === 'routed')
    return (
      <Body size="medium" data-result-route={routed.route}>
        <span className="text-on-surface-variant">took the route </span>
        <span className="font-mono">{routed.route}</span>
      </Body>
    );
  return null;
}

/**
 * What one final step gave: its name, linked to its part, what it said in a line, then its Gave (fields, files, values); for a node that
 * runs no session, what it did — the card it sent, the route it took.
 */
function Gave({ run, step, now }: { run: RunDetail; step: string; now: Date }) {
  const own = run.steps.find((s) => s.name === step);
  const { gave } = stepPartOf(run, step, now);
  if (!own) return null;
  return (
    <div data-result-gave={step} className="space-y-2">
      <ToPart run={run.id} step={step} />
      <Routed message={own.message} sent={own.sent ?? null} />
      {own.closeout?.summary && (
        <Body size="medium" className="break-words">
          {own.closeout.summary}
        </Body>
      )}
      {gave !== 'none' && <PartGave step={own} gave={gave} size="L" />}
    </div>
  );
}

/** Whether every final step the run will run is done, and there is one: what the box says of a run that ended with nothing given. */
const finished = (steps: ReturnType<typeof resultStepsOf>) => {
  const owed = steps.filter((s) => s.final && s.stands !== 'skipped');
  return owed.length > 0 && owed.every((s) => s.stands === 'done');
};

/** The run's result: what its final steps gave, each in turn, or where it stands, linked to the step that says it. */
function Result({ run }: { run: RunDetail }) {
  const now = new Date(useNow(30_000));
  const steps = resultStepsOf(run);
  const result = resultOf(steps);
  if (result.kind === 'gave')
    return (
      <div className="space-y-4">
        {result.steps.map((step) => (
          <Gave key={step} run={run} step={step} now={now} />
        ))}
      </div>
    );
  const end = runEndOf(run);
  if (end !== null && result.why !== 'failed')
    return (
      <Body size="medium" data-result-ended={end}>
        Nothing given.{' '}
        {end === 'calledOff' ? (
          <>
            The run was <span className={cn('font-medium', ink[ENDED.cancelled.hue])}>{ENDED.cancelled.word}</span> before its last steps
            gave.
          </>
        ) : finished(steps) ? (
          'The run ended, and its last steps finished with nothing to give.'
        ) : (
          'The run ended before its last steps gave.'
        )}
      </Body>
    );
  const { words, hue } = STANDS[result.why];
  return (
    <Body size="medium" data-result-stands={result.why}>
      Nothing given yet. Where it stands: <span className={cn('font-medium', ink[hue])}>{words}</span>
      {result.step === null ? (
        ', nothing left to run.'
      ) : (
        <>
          {', '}
          <ToPart run={run.id} step={result.step} />.
        </>
      )}
    </Body>
  );
}

/** The ask beside the result: the run's brief and the card it came from, then what it gave or where it stands (`resultOf`). */
export function RunResult({ run }: { run: RunDetail }) {
  return (
    <div className="grid items-start gap-6 @3xl/page:grid-cols-2">
      <section aria-label="The ask" data-run-ask className="min-w-0 space-y-3">
        <Label size="large" component="h2" colorRole="on-surface-variant">
          The ask
        </Label>
        <Markdown>{run.brief}</Markdown>
        {run.fromNote && (
          <Body size="medium" data-from={run.from?.inbox}>
            {run.fromNote}
          </Body>
        )}
        {run.startedBy && (
          <Body size="medium" data-started-by={run.startedBy.run}>
            <span className="text-on-surface-variant">Started by </span>
            <TextLink to="/runs/$runId" params={{ runId: run.startedBy.run }} title={`The run ${run.startedBy.run}`}>
              {run.startedBy.run}
            </TextLink>
            <span className="text-on-surface-variant">, at its step </span>
            <span className="font-mono">{run.startedBy.node}</span>
            {run.startedBy.part !== undefined && (
              <>
                <span className="text-on-surface-variant">, as its part </span>
                <span className="font-mono" data-started-part={run.startedBy.part}>
                  {run.startedBy.part}
                </span>
              </>
            )}
          </Body>
        )}
      </section>
      <section aria-label="The result" data-run-result={resultOf(resultStepsOf(run)).kind} className="min-w-0 space-y-3">
        <Label size="large" component="h2" colorRole="on-surface-variant">
          The result
        </Label>
        <Result run={run} />
      </section>
    </div>
  );
}
