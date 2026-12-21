import type { ReactNode } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { useQuery } from '@tanstack/react-query';
import { decisionQuery } from '../../lib/api/decision.ts';
import { useStepsRead, type RunDetail, type StepView } from '../../lib/runView';
import { Reading, ReadingLines } from '../look';
import { askedIn, needOf, stepAnchor } from '../../lib/asks';
import { decidableRun, decisionStamp, isDecidable } from '../../lib/decide';
import { OPENS } from '../../lib/words';
import { gateBrief, gateFacts, gateOfStep, needWords } from '../../lib/gate';
import { cn } from '../../lib/utils';
import { RouteLink } from '../agent/AgentParts';
import { FactList, LINK } from '../step/Facts';
import { Gate } from './Gate';
import { Markdown } from '../markdown/Markdown';
import { StepPolicy } from '../step/Told';
import { Body, Label } from '@/components/ui/ds';

type Step = StepView;

/** What a gate is, said once, where a person meets one. */
const GATE_SENTENCE = 'A gate waits on you: approve, or send it back.';

/**
 * What a run asks of a person at this step, first in its inspector, above everything else: at a gate, which step waits, what approving does
 * and what sending back does, the facts to decide on, the step's policy (`StepPolicy`), and the answer itself (`Gate`); for a question or a
 * blocked session, what is asked and a link to the run's page where it is answered; for a result nobody decided, the same, on whichever
 * step is open. Nothing where the run waits on nobody.
 */
export function Asked({ run, step }: { run: RunDetail; step: Step }) {
  const gate = gateOfStep(run, step);
  if (gate) return <GateBrief run={run} step={step} />;
  const need = needOf(step, run.waitingOnYou.includes(step.name), run.cancelledAt !== null);
  if (need?.kind === 'asks')
    return (
      <Waits run={run} anchor={step.name} kind={need.kind}>
        <div className="break-words">
          <strong>{need.step}</strong> asks: <Markdown className="max-h-72 overflow-y-auto pr-1">{need.needs}</Markdown>
        </div>
      </Waits>
    );
  if (need) return <Waits run={run} anchor={step.name} kind={need.kind} said={needWords(need)} />;
  if (run.toDecide?.kind === 'result' && run.cancelledAt === null)
    return <Waits run={run} anchor={null} kind="result" said={`The run's result waits on you: ${run.toDecide.said}.`} />;
  return null;
}

/**
 * A gate, told: the words off the record, the facts under them, then Approve and Send back. The facts read the run's decision once for this
 * state of the run, as the run page's Decide section does — what it touched, and whether each branch still merges onto the base — on the
 * detail the inspector has, never on the list the Factory polls. Drawn wherever a step's gate is answered: the inspector, and a step a
 * message links to (`components/nemia/chat/ChatBrought.tsx`).
 */
export function GateBrief({ run, step }: { run: RunDetail; step: Step }) {
  const gate = gateOfStep(run, step)!;
  const next = run.graph.edges.filter((e) => (e.kind === 'after' || e.kind === 'route') && e.from === step.name).map((e) => e.to);
  const brief = gateBrief(gate, next);
  const { data } = useQuery({ ...decisionQuery(run.id, decisionStamp(run)), enabled: decidableRun(run) });
  const looping = useStepsRead(
    run.id,
    run,
    run.steps.filter((s) => s.spec?.loop).map((s) => s.name),
  );
  const facts = looping.view ? gateFacts(looping.view, isDecidable(data) ? data : null) : null;

  return (
    <section
      aria-label={`What ${step.name} asks of you`}
      data-asked="approve"
      className="space-y-3 border border-yours bg-surface-container-low p-3"
    >
      <Label size="medium" component="h3" className="text-yours uppercase">
        Waiting on you
      </Label>
      <p data-brief="waits" className="break-words">
        {brief.waits}
      </p>
      <p data-brief="gate" className="break-words">
        {GATE_SENTENCE}
      </p>
      <p data-brief="approving" className="break-words">
        {brief.approving}
      </p>
      {brief.sendingBack && (
        <p data-brief="sending-back" className="break-words">
          {brief.sendingBack}
        </p>
      )}
      {facts ? (
        <FactList runId={run.id} facts={facts} label="Facts" className="border-t border-outline-variant pt-2" />
      ) : looping.error ? (
        <ReadTrouble what="the steps that loop" error={looping.error} />
      ) : (
        <Reading label="Reading the facts…">
          <ReadingLines widths={['w-2/3', 'w-1/2']} className="gap-2" />
        </Reading>
      )}
      <StepPolicy layers={step.layers} />
      <div className="border-t border-outline-variant pt-3">
        <Gate
          runId={run.id}
          step={step.name}
          approveLine={step.commands.approve}
          back={gate.back}
          framed={false}
          questions={askedIn(step.closeout)}
          budgets={step.gate?.budgets}
          changes={step.gate?.changes}
        />
      </div>
    </section>
  );
}

/**
 * What else a run waits on a person for — a question, a session the harness blocked, a result nobody decided — in words, with the way to
 * the run's page where it is answered: the step's section, or the Decide section. No answer here: inline answers are for gates alone.
 * `said` is words the board composed, said as they are; `children`, what an agent wrote, drawn as its markdown, in their place.
 */
function Waits({
  run,
  anchor,
  kind,
  said,
  children,
}: {
  run: RunDetail;
  anchor: string | null;
  kind: string;
  said?: string;
  children?: ReactNode;
}) {
  return (
    <section aria-label="What the run asks of you" data-asked={kind} className="space-y-2 border border-yours bg-surface-container-low p-3">
      <Label size="medium" component="h3" className="text-yours uppercase">
        Waiting on you
      </Label>
      {children ?? <p className="break-words whitespace-pre-wrap">{said}</p>}
      <RouteLink
        to="/runs/$runId"
        params={{ runId: run.id }}
        hash={anchor ? stepAnchor(anchor) : 'decide'}
        data-answer-link
        className={cn('', LINK)}
      >
        <Body size="small" component="span">
          {OPENS}
        </Body>
      </RouteLink>
    </section>
  );
}
