/**
 * What a run asks of a person, as a list in the frame's bar: a line per ask (`runAsksOf`), each a button that shows the step it is of in
 * the bar, where its part holds the form that answers it; then what the run waits on other runs for and a person's hold, and who has it
 * in hand. It lists and points: nothing is answered here. The run's own page frames its first ask whole (`RunAsk`).
 */
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { container } from '@/lib/meaning';
import { askingStepsOf, runAsksOf, type RunAsk } from '@/lib/runAsks';
import { useStepsRead, type RunDetail } from '@/lib/runView';
import { Body, Label, Pressable } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { Reading, ReadingLines } from '../look';
import { RunWait } from './RunWait';
import { WaitFixes } from '../gate/StepFixes';
import { AssigneeLine } from '@/components/look';

/** A line of what the run asks: the step's name and what it asks, a button that shows the step; a result with no step, its words. */
function AskLine({ ask, onStep }: { ask: RunAsk; onStep: (step: string) => void }) {
  const { step } = ask;
  return (
    <li data-ask={ask.kind} data-step={step ?? undefined} className="min-w-0 break-words">
      {step === null ? (
        ask.line
      ) : (
        <Pressable data-ask-link={step} className="inline underline underline-offset-2" onPress={() => onStep(step)}>
          {ask.kind === 'decide' || ask.kind === 'gate' ? (
            ask.line
          ) : (
            <>
              <strong>{step}</strong> {ask.line}
            </>
          )}
        </Pressable>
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
 * What the run `run` asks of a person, in the frame's bar: a line per ask, a button that shows its step through `onStep`; then its wait
 * on runs and its hold, each in the package's words (`RunWait`), Lift being the run's menu's, and who has it in hand (`AssigneeLine`).
 * Nothing at all for a run that asks nothing, waits on nobody and is in nobody's hand.
 * @param props.run The run's detail.
 * @param props.onStep What a press on an ask's step does with its name.
 */
export function AsksOfYou({ run, onStep }: { run: RunDetail; onStep: (step: string) => void }) {
  const read = useStepsRead(run.id, run, askingStepsOf(run));
  const asks = read.view ? runAsksOf(read.view).filter((ask) => ask.kind !== 'sent') : [];
  if (read.view && !asks.length && !run.waiting && !run.holding && !run.assignee) return null;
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
                <AskLine key={`${ask.kind}:${ask.step ?? ''}`} ask={ask} onStep={onStep} />
              ))}
            </ul>
          </section>
        </Body>
      )}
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
      {run.assignee && <AssigneeLine assignee={run.assignee} />}
    </div>
  );
}
