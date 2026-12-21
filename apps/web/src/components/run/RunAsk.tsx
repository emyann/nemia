/**
 * What the run asks of a person, framed once at the top of its page: the first ask (`runAsksOf`) in a frame in the yours container, headed
 * `Waits on you` with its line, holding the form that answers it — the asking step's part at M, with its gate, its answer or its
 * Continue, the one filled action — or, for a decision with no step, what there is to decide. Any further ask follows as a line that
 * shows its step in the frame's bar. Nothing for a run that asks nothing.
 */
import { useQuery } from '@tanstack/react-query';
import { agentsQuery } from '@/lib/api/agents';
import { askingStepsOf, runAsksOf } from '@/lib/runAsks';
import { useStepsRead, type RunDetail } from '@/lib/runView';
import { useBar } from '@/lib/useBar';
import { Body, Label, Pressable } from '@/components/ui/ds';
import { CutFrame } from '../look';
import { Decide } from '../gate/Decide';
import { StepPart } from '../step/part/StepPart';
import { Gate } from '../gate/Gate';
import { askedIn } from '@/lib/asks';
import { gateOfStep } from '@/lib/gate';

/** The step `step` of the run `view`, whose steps the frame has read, as its part at M in the ask's frame. */
function Form({ view, step }: { view: RunDetail; step: string }) {
  const agents = useQuery(agentsQuery);
  const own = view.steps.find((s) => s.name === step);
  const gate = own ? gateOfStep(view, own) : null;
  if (own && gate)
    return (
      <div data-run-ask-form className="min-w-0">
        <Gate
          runId={view.id}
          step={step}
          approveLine={own.commands.approve}
          back={gate.back}
          framed={false}
          questions={askedIn(own.closeout)}
          budgets={own.gate?.budgets}
          changes={own.gate?.changes}
        />
      </div>
    );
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

/** The run `run`'s ask, framed. */
export function RunAsk({ run }: { run: RunDetail }) {
  const { show, open } = useBar();
  const read = useStepsRead(run.id, run, askingStepsOf(run));
  const asks = read.view ? runAsksOf(read.view) : [];
  const [first, ...more] = asks;
  if (!first || !read.view) return null;
  return (
    <section aria-label="Waits on you" data-run-ask={first.kind} data-step={first.step ?? undefined} className="space-y-2">
      <CutFrame hue="yours" size={24} className="w-full">
        <div className="space-y-3 p-4">
          <div className="space-y-1">
            <Label size="large" component="h2">
              Waits on you
            </Label>
            <Body size="medium" className="break-words">
              {first.line}
            </Body>
          </div>
          {first.step === null ? (
            <Decide run={read.view} />
          ) : open?.kind === 'step' && open.run === run.id && open.step === first.step ? null : (
            <Form view={read.view} step={first.step} />
          )}
        </div>
      </CutFrame>
      {more.length > 0 && (
        <ul className="space-y-1">
          {more.map((ask) => (
            <Body key={`${ask.kind}:${ask.step ?? ''}`} size="medium" component="li" data-ask={ask.kind} className="min-w-0 break-words">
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
