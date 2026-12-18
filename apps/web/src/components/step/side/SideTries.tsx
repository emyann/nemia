/**
 * The step's tries, newest first (`tryRowsOf`): each its word, its summary on a line, its time and its own cost, with a person's answer
 * under the try it answered and who gave it. A try opens to its summary whole, its checks and its commit hashes, which show nowhere else.
 */
import { actorWords } from 'objects';
import { useState } from 'react';
import type { StepView } from '@/lib/runView';
import { budgetWord } from '@/lib/money';
import { outcomeOf, outcomeWord } from '@/lib/outcome';
import { tryRowsOf } from '@/lib/stepSide';
import { timeOfDay } from '@/lib/timeOfDay';
import { summaryShown } from '@/lib/transcript';
import { CheckLine } from './CheckLine';
import { Fold } from '../part/Fold';
import { Body, Label } from '@/components/ui/ds';

/** A try of the step, as the list reads it. */
type Try = StepView['tries'][number];

/** The commit hashes a try's closeout holds: the fields its output marked by the `commit` shape, a hash or a list of them. */
function commitsOf(t: Try) {
  const shapes = t.closeout?.shapes ?? {};
  const output: Record<string, unknown> = t.closeout?.output ?? {};
  return Object.keys(shapes).flatMap((name) => {
    const value = output[name];
    return shapes[name] === 'commit' ? (Array.isArray(value) ? value.map(String) : typeof value === 'string' ? [value] : []) : [];
  });
}

/** The word of a try: its outcome, `asked` where it signed off blocked with questions, or its phase while it has no closeout. */
function wordOf(t: Try) {
  if (t.closeout?.outcome === 'blocked' && t.closeout.questions.length > 0) return 'asked';
  const outcome = outcomeOf(t, 'no closeout');
  return outcome.by === 'nobody' ? t.phase : outcomeWord(outcome);
}

/** The span of a try's session in times of day, from where it started to where it ended, or to now while it runs. */
function spanOf(t: Try) {
  const latest = t.attempts.latest;
  if (!latest) return null;
  return latest.endedAt
    ? `${timeOfDay(new Date(latest.startedAt))}–${timeOfDay(new Date(latest.endedAt))}`
    : timeOfDay(new Date(latest.startedAt));
}

/** A row of the list, as `tryRowsOf` gives it. */
type Row = ReturnType<typeof tryRowsOf>[number];

/**
 * One try's row: its word, time and cost on the fold's line, the summary on a line under it and the answer under that.
 * @param props.step The step.
 * @param props.t The try.
 * @param props.row Its row, with its own cost and the answer given to the try after it.
 */
function TryItem({ step, t, row }: { step: StepView; t: Try; row: Row }) {
  const summary = step.timeline.find((x) => x.try === t.try)?.said ?? (t.closeout ? summaryShown(t.closeout.summary) : null);
  const checks = t.checks ?? (t.check ? [t.check] : []);
  const [opened, setOpened] = useState(false);
  return (
    <li data-try={t.try} className="min-w-0 space-y-1">
      <Fold
        name={`try-${t.try}`}
        onOpenChange={setOpened}
        title={
          <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2 normal-case">
            <span className="font-mono">{t.try}</span>
            <span data-try-word>{wordOf(t)}</span>
            {step.tries.some((x) => x.round > 1) && <span className="font-mono">round {t.round}</span>}
            <span className="font-mono">{spanOf(t)}</span>
            {row.cost !== null && (
              <span data-try-cost className="font-mono">
                {budgetWord(row.cost)}
              </span>
            )}
          </span>
        }
      >
        {summary && (
          <Body size="medium" className="whitespace-pre-wrap break-words">
            {summary}
          </Body>
        )}
        {checks.map((check, i) => (
          <CheckLine key={i} check={check} />
        ))}
        {commitsOf(t).map((hash) => (
          <Body key={hash} size="small" component="div" data-commit className="font-mono break-all">
            {hash}
          </Body>
        ))}
      </Fold>
      {summary && !opened && (
        <Body size="small" colorRole="on-surface-variant" className="truncate" title={summary}>
          {summary}
        </Body>
      )}
      {row.answer && (
        <div data-try-answer className="border-l-2 border-outline-variant pl-3">
          <Body size="small" className="break-words whitespace-pre-wrap">
            <span className="font-medium text-on-surface-variant">your answer:</span> {row.answer.text}
          </Body>
          {row.answer.by && (
            <Body size="small" colorRole="on-surface-variant">
              {row.answer.by}
            </Body>
          )}
        </div>
      )}
    </li>
  );
}

/**
 * The tries section of `step`.
 * @param props.step The step.
 */
export function SideTries({ step }: { step: StepView }) {
  const rows = tryRowsOf(
    step.tries.map((t) => ({
      try: t.try,
      answer: t.answer,
      answeredBy: t.answeredBy ? actorWords(t.answeredBy) : null,
      costUsd: step.timeline.find((x) => x.try === t.try)?.used?.costUsd ?? null,
      sessionOf: step.timeline.find((x) => x.try === t.try)?.sessionOf ?? null,
    })),
  );
  if (rows.length === 0) return null;
  return (
    <section data-side-tries aria-label="Tries" className="min-w-0 space-y-2">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        Tries · {rows.length}
      </Label>
      <ol className="space-y-3">
        {rows.map((row) => {
          const t = step.tries.find((x) => x.try === row.try);
          return t && <TryItem key={t.try} step={step} t={t} row={row} />;
        })}
      </ol>
    </section>
  );
}
