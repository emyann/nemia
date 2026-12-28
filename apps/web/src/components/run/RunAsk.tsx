/**
 * What the run asks of a person, framed once at the top of its page: the first ask (`runAsksOf`) in a frame in the yours container: a
 * step's gate (`Gate`), which says itself what it asks; else headed `Waits on you` with its line, over the form that answers it — the
 * asking step's part at M, with its answer or its Continue, the one filled action — or, for a join, the fixes of its stopped parts, or,
 * for a decision with no step, what there is to decide. Any further ask follows as a line that shows its step in the frame's bar, one that
 * is sent among them. Where every ask is sent and the run has not picked them up, each says so (`SentAsk`), in a frame that waits on
 * nobody. Nothing for a run that asks nothing.
 */
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import { askingStepsOf, runAsksOf, waitKeyOf, waitKeysOf } from '@/lib/runAsks';
import { useStepsRead, type RunDetail } from '@/lib/runView';
import { sentOf } from '@/lib/sent';
import { useBar } from '@/lib/useBar';
import { Body, Label, Pressable } from '@/components/ui/ds';
import { CutFrame, useArrivals } from '../look';
import { Decide } from '../gate/Decide';
import { StepPart } from '../step/part/StepPart';
import { Gate } from '../gate/Gate';
import { SentAsk } from '../gate/SentAsk';
import { StepFixes } from '../gate/StepFixes';
import { blockingOf } from '@/lib/blocking';
import { gateOfStep } from '@/lib/gate';

/** The step `step` of the run `view`, whose steps the frame has read, as its part at M in the ask's frame. */
function Form({ view, step }: { view: RunDetail; step: string }) {
  const agents = useQuery(agentsQuery);
  return (
    <StepPart
      view={view}
      step={step}
      size="M"
      agents={agents.data}
      frame={(body) => (
        <div data-run-ask-form className="min-w-0 space-y-3">
          {body}
        </div>
      )}
    />
  );
}

/** The fixes of the stopped parts of the join `step`, alone: a join runs no session, so its part has nothing else to say. */
const JoinForm = ({ runId, step }: { runId: string; step: RunDetail['steps'][number] }) => (
  <ul data-run-ask-form className="min-w-0">
    <StepFixes runId={runId} step={step.name} blocking={blockingOf(step)} />
  </ul>
);

/**
 * The first ask in words, over the form that answers it, which is left out while the step's bar is open on it. What stops a step is said
 * by its form, over its fixes, so the line says it only where the form is not drawn.
 */
function Said({ view, ask, elsewhere }: { view: RunDetail; ask: ReturnType<typeof runAsksOf>[number]; elsewhere: boolean }) {
  const said = ask.kind !== 'stop' || elsewhere;
  const joins = view.steps.find((one) => one.name === ask.step && one.join);
  const form = () => {
    if (ask.step === null) return <Decide run={view} />;
    if (elsewhere) return null;
    return joins ? <JoinForm runId={view.id} step={joins} /> : <Form view={view} step={ask.step} />;
  };
  return (
    <>
      <div className="space-y-1">
        <Label size="large" component="h2" data-wait-ring className="w-fit">
          Waits on you
        </Label>
        {said && (
          <Body size="medium" className="break-words">
            {ask.line}
          </Body>
        )}
      </div>
      {form()}
    </>
  );
}

/** A run whose every ask is sent: each in its place, in a frame that waits on nobody. */
function Sents({ run }: { run: RunDetail }) {
  return (
    <section aria-label="Sent" data-run-ask="sent" className="space-y-2">
      <CutFrame hue="none" size={24} className="w-full">
        <div className="space-y-3 p-4">
          {sentOf(run).map((sent) => (
            <SentAsk key={sent.step} sent={sent} />
          ))}
        </div>
      </CutFrame>
    </section>
  );
}

/** What tells one line of the run's asks from another. */
const keyOf = (ask: ReturnType<typeof runAsksOf>[number]) => `${ask.kind}:${ask.step ?? ''}`;

/** The run `run`'s ask, framed, its edge drawn down where a step newly waits while the page is open (`useArrivals`). */
export function RunAsk({ run }: { run: RunDetail }) {
  const { show, open } = useBar();
  const read = useStepsRead(run.id, run, askingStepsOf(run));
  const asks = read.view ? runAsksOf(read.view) : [];
  const arrives = useArrivals(read.view ? waitKeysOf(asks) : null, run.id);
  const [first, ...more] = asks;
  if (!first || !read.view) return null;
  if (first.kind === 'sent') return <Sents run={read.view} />;
  const own = read.view.steps.find((s) => s.name === first.step);
  const gated = own && gateOfStep(read.view, own) ? own : null;
  const elsewhere = open?.kind === 'step' && open.run === run.id && open.step === first.step;
  return (
    <section
      aria-label="Waits on you"
      data-run-ask={first.kind}
      data-step={first.step ?? undefined}
      data-arrives={arrives(waitKeyOf(first)) ? '' : undefined}
      className="space-y-2"
    >
      <CutFrame hue="yours" size={24} className="w-full">
        <div className="space-y-3 p-4">
          {gated && !elsewhere ? (
            <div data-run-ask-form className="min-w-0">
              <Gate run={read.view} step={gated} place="page" />
            </div>
          ) : (
            <Said view={read.view} ask={first} elsewhere={elsewhere} />
          )}
        </div>
      </CutFrame>
      {more.length > 0 && (
        <ul className="space-y-1">
          {more.map((ask) => (
            <Body key={keyOf(ask)} size="medium" component="li" data-ask={ask.kind} className="min-w-0 break-words">
              {ask.step === null ? (
                ask.line
              ) : (
                <Pressable
                  data-ask-link={ask.step}
                  className="inline underline underline-offset-2"
                  onPress={() => show({ kind: 'step', run: run.id, step: ask.step! })}
                >
                  {ask.kind === 'decide' || ask.kind === 'gate' ? (
                    ask.line
                  ) : (
                    <>
                      <strong>{ask.step}</strong> {ask.line}
                    </>
                  )}
                </Pressable>
              )}
            </Body>
          ))}
        </ul>
      )}
    </section>
  );
}
