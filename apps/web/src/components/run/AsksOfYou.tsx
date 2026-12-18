/**
 * The top of a run's page: what the run asks of a person, a line each (`runAsksOf`), each line pointing to the step it is of, where its
 * part holds the form that answers it (the gate, the answer, Continue); then what the run waits on other runs for and a person's hold;
 * and, folded, what the command line's decide shows of the run. It lists and points: nothing is answered here.
 */
import type { ReactNode } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { stepAnchor } from '@/lib/asks';
import { useQuery } from '@tanstack/react-query';
import { decisionQuery } from '@/lib/api/decision';
import { decidableRun, decisionStamp, isDecidable } from '@/lib/decide';
import { container } from '@/lib/meaning';
import { askingStepsOf, runAsksOf, type RunAsk } from '@/lib/runAsks';
import { useStepsRead, type RunDetail } from '@/lib/runView';
import { setTry } from '@/lib/tryAddress';
import { Body, Label, Pressable } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { Reading, ReadingLines, TextLink } from '../look';
import { Decide } from '../gate/Decide';
import { Fold } from '../step/part/Fold';
import { RunWait } from './RunWait';
import { AssigneeLine } from '@/components/look';

/**
 * The link of a line to the step `step`: on the run's page, the step's part (`#step-<name>`), showing its current try, the one that asks;
 * given `onStep`, as in the frame's bar where the parts are not drawn, a button that shows the step there.
 */
function ToStep({ run, step, onStep, children }: { run: string; step: string; onStep?: (step: string) => void; children: ReactNode }) {
  if (onStep)
    return (
      <Pressable data-ask-link={step} className="inline underline underline-offset-2" onPress={() => onStep(step)}>
        {children}
      </Pressable>
    );
  return (
    <TextLink
      to="/runs/$runId"
      params={{ runId: run }}
      hash={stepAnchor(step)}
      search={(prev) => setTry(prev, step, null)}
      data-ask-link={step}
      className="underline underline-offset-2"
    >
      {children}
    </TextLink>
  );
}

/** A line of what the run asks: the step's name and what it asks, the whole line pointing to the step; a result with no step, its words. */
function AskLine({ run, ask, onStep }: { run: string; ask: RunAsk; onStep?: (step: string) => void }) {
  return (
    <li data-ask={ask.kind} data-step={ask.step ?? undefined} className="min-w-0 break-words">
      {ask.step === null ? (
        ask.line
      ) : (
        <ToStep run={run} step={ask.step} onStep={onStep}>
          {ask.kind === 'decide' || ask.kind === 'gate' ? (
            ask.line
          ) : (
            <>
              <strong>{ask.step}</strong> {ask.line}
            </>
          )}
        </ToStep>
      )}
    </li>
  );
}

/** What stands where the asks are not read yet: that they are, or, with `error`, why the read failed. */
function AsksUnread({ error }: { error: unknown }) {
  if (error) return <ReadTrouble what="what the run asks of you" error={error} />;
  return (
    <Reading label="Reading asks…">
      <ReadingLines widths={['w-2/3', 'w-1/2']} className="gap-2" />
    </Reading>
  );
}

/**
 * What the run `run` asks of a person, top of its page: a line per ask, linked to its step's part, or given `onStep` (the frame's bar) a
 * button that shows the step; then its wait on runs and its hold, each in the package's words (`RunWait`), Lift being the run's menu's,
 * and who has it in hand (`AssigneeLine`), its asks still offered to whoever reads them;
 * and, on the page, what the command line's decide shows, folded: under the asks, or where nothing is asked, once the api says there is
 * something to decide — a finished run asks nothing and still has its branch to land or drop. Nothing at all for a run that asks nothing,
 * waits on nobody, is in nobody's hand and has nothing to decide.
 */
export function AsksOfYou({ run, onStep }: { run: RunDetail; onStep?: (step: string) => void }) {
  const read = useStepsRead(run.id, run, askingStepsOf(run));
  const opened = read.view ?? run;
  const asks = read.view ? runAsksOf(read.view) : [];
  const decidable = !onStep && decidableRun(run);
  const { data } = useQuery({ ...decisionQuery(run.id, decisionStamp(run)), enabled: decidable && !asks.length });
  const decide = decidable && (asks.length > 0 || isDecidable(data));
  if (read.view && !asks.length && !run.waiting && !run.holding && !run.assignee && !decide) return null;
  return (
    <div data-asks={asks.length} className="space-y-2">
      {!read.view && <AsksUnread error={read.error} />}
      {asks.length > 0 && (
        <Body size="medium" component="div" className="contents">
          <section aria-label="Asks of you" className={cn('space-y-1.5 px-3 py-2', container.yours)}>
            <Label size="large" component="h2">
              Asks of you
            </Label>
            <ul className="space-y-1">
              {asks.map((ask) => (
                <AskLine key={`${ask.kind}:${ask.step ?? ''}`} run={run.id} ask={ask} onStep={onStep} />
              ))}
            </ul>
          </section>
        </Body>
      )}
      {decide && (
        <Fold name="decide" title="What there is to decide, and the commands">
          <Decide run={opened} />
        </Fold>
      )}
      {run.waiting && <RunWait label="Waiting on runs" wait={run.waiting} />}
      {run.holding && <RunWait label="Held" wait={run.holding} actor={run.holding.actor} />}
      {run.assignee && <AssigneeLine assignee={run.assignee} />}
    </div>
  );
}
