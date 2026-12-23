/**
 * Hiring into a step, in the factory a page is read in, through its `Hire` (named `<workflow>.<step>`): the agent hired, with Fire;
 * else why none can be hired, in the package's words; else a picker of the agents beside the step's workflow, with Hire, and, on a
 * workflow of yours, New agent, which comes back to hire.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PendingButton } from '@/components/look';
import { Select, SelectItem } from '@/components/ui/ds';
import { fireAgent, hireAgent } from '../../lib/api/factories.ts';
import { stepQuery, type PagePlace, type WorkflowStepPage } from '../../lib/api/workflows.ts';
import { invalidateHires } from '../../lib/agentWrites';
import { AgentLink, RouteLink } from '../agent/AgentParts';
import { YoursFolder } from '../workflow/WorkflowParts';
import { cn } from '@/lib/utils';
import { focusRing } from '@/components/ui/ds/utils';

const LINK = cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/** What a person asks of a step's hire: an agent hired into it, or the one hired fired. */
type Ask = { kind: 'hire'; agent: string } | { kind: 'fire' };

/**
 * Hiring into the step `step` of `workflow`, read from `from`, in `place`: drawn once the step's read is there, and nothing before it,
 * nor with no factory picked, where a hire is no one's — the default factory's refusal is said only in it, picked. It also says how a
 * new agent is added to one of the repository's workflows.
 */
export function StepHire({ from, workflow, step, place }: { from: string; workflow: string; step: string; place: PagePlace }) {
  const { data: page } = useQuery(stepQuery(from, workflow, step, place));
  if (!page || place.factory === undefined) return null;
  return <Hiring page={page} place={place} />;
}

/** The step's hire as `page` reads it, with the writes that change it, and a write's refusal in place. */
function Hiring({ page, place }: { page: WorkflowStepPage; place: PagePlace }) {
  const queryClient = useQueryClient();
  const { factory, hired, hiring } = page;
  const into = `${page.workflow}/${page.step}`;
  const write = useMutation({
    mutationFn: (ask: Ask) => (ask.kind === 'hire' ? hireAgent(factory ?? '', into, ask.agent) : fireAgent(factory ?? '', into)),
    onSettled: () => invalidateHires(queryClient),
  });
  const send = (ask: Ask) => {
    write.reset();
    write.mutate(ask);
  };
  const out = write.isPending ? write.variables.kind : null;
  return (
    <div data-step-hire={page.step} className="space-y-1.5">
      {factory && hired ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-small">
          <span className="text-on-surface-variant">
            {factory} hires <AgentLink from={page.from} name={hired} place={place} className="text-on-surface" /> into this step.
          </span>
          <PendingButton
            pending={out === 'fire'}
            isDisabled={out !== null}
            variant="outlined"
            size="xsmall"
            data-fire={hired}
            onPress={() => send({ kind: 'fire' })}
          >
            Fire
          </PendingButton>
        </p>
      ) : hiring.refused !== null ? (
        <p data-hire-refused className="text-body-small text-on-surface-variant">
          {hiring.refused}
        </p>
      ) : (
        <Picker page={page} pending={out === 'hire'} held={out !== null} onHire={(agent) => send({ kind: 'hire', agent })} />
      )}
      {hiring.refused === null && !hired && <NewAgent page={page} />}
      {write.error && (
        <p role="alert" data-hire-write-refused className="text-body-small text-failure">
          {write.variables?.kind === 'fire' ? 'Not fired' : 'Not hired'}: {write.error.message}
        </p>
      )}
    </div>
  );
}

/** The agents beside the step's workflow, to pick one from, and Hire; or that there is none to pick. */
function Picker({
  page,
  pending,
  held,
  onHire,
}: {
  page: WorkflowStepPage;
  pending: boolean;
  held: boolean;
  onHire: (agent: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const { agents } = page.hiring;
  if (agents.length === 0)
    return (
      <p data-hire-none className="text-body-small text-on-surface-variant">
        No agents to hire.
      </p>
    );
  return (
    <div className="flex flex-wrap items-start gap-2">
      <Select
        label="Agent"
        value={picked}
        onChange={(key) => setPicked(key == null ? null : String(key))}
        isDisabled={held}
        data-hire-picker
        className="w-64 max-w-full"
      >
        {agents.map((agent) => (
          <SelectItem
            key={agent.name}
            id={agent.name}
            textValue={agent.name}
            data-hire-agent={agent.name}
            label={<span className="font-mono">{agent.name}</span>}
            supportingText={agent.description || undefined}
          />
        ))}
      </Select>
      <PendingButton
        pending={pending}
        data-hire
        variant="outlined"
        className="mt-2"
        isDisabled={picked === null || held}
        onPress={() => picked !== null && onHire(picked)}
      >
        Hire
      </PendingButton>
    </div>
  );
}

/**
 * Where a new agent for the step comes from: on a workflow of yours, New agent, which writes one and hires it here; on one of the
 * repository's, said on its page alone: through a card, or by copying the workflow into yours.
 */
function NewAgent({ page }: { page: WorkflowStepPage }) {
  if (page.from === 'user')
    return (
      <RouteLink
        to="/agents/new"
        search={{ into: page.factory ?? undefined, workflow: page.workflow, step: page.step }}
        data-new-agent
        className={`text-body-small text-on-surface-variant ${LINK}`}
      >
        New agent
      </RouteLink>
    );
  return (
    <p data-new-agent-repo className="text-body-small text-on-surface-variant">
      New agent: file a card on{' '}
      <RouteLink to="/inbox" className={LINK}>
        Inbox
      </RouteLink>
      , or copy to <YoursFolder />.
    </p>
  );
}
