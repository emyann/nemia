import { useQuery } from '@tanstack/react-query';
import { Body } from '@/components/ui/ds';
import { agentQuery, type readAgent } from '@/lib/api/agents';
import type { PagePlace, WorkflowStepPage } from '@/lib/api/workflows';
import { workflowLink } from '@/lib/factoryAddress';
import { focusRing } from '../../ui/ds/utils';
import { cn } from '@/lib/utils';
import { AgentLink } from '../../agent/AgentParts';
import { RouteLink, Pane } from '@/components/look';
import { StepHire } from '../StepHire';
import { LayerRead } from './LayerRead';
import { ServerList, SkillList } from './StepOwn';
import { RuleSections } from './StepTools';

/**
 * The agent a page names: the one the factory hires, else the one its file's `agent:` key names; null for none.
 * @param page The step's page.
 */
export const agentOf = (page: WorkflowStepPage) =>
  (page.factory && page.hired) || (page.keys.find((row) => row.key === 'agent')?.value ?? null);

const LINK = cn('text-on-surface underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing());

/** The agent's own page, as the board reads it. */
type AgentRead = Awaited<ReturnType<typeof readAgent>>;

/**
 * The step's agent as hired: its role and keys beside the step's overrides, what a step may override, its own skills, its instructions
 * with Read, and its own fence by tool; Hire and Fire beside it, and with no factory picked, each factory that hires into the step. The
 * agent's own page is read with no suspense: where it is pending or unread, what the step's page serves (its keys with the step's
 * overrides) is still drawn, and its role and what a step may override wait for the read.
 * @param props.page The step's page.
 * @param props.place The factory and repository the page is read in.
 */
export function StepAgentTab({ page, place }: { page: WorkflowStepPage; place: PagePlace }) {
  const agent = agentOf(page);
  const { data: read } = useQuery({ ...agentQuery(page.from, agent ?? '', page.from === 'repo' ? place : {}), enabled: agent !== null });
  const share = page.shares.agent;
  const words = page.layerWords.find((one) => one.layer === 'instructions')?.words ?? null;
  return (
    <div className="space-y-6">
      <Pane title="Agent">
        <AgentLine page={page} agent={agent} place={place} />
        <HiredIn page={page} />
        {(read || page.settings.length > 0) && <Facts page={page} read={read} />}
      </Pane>
      {share && <AgentShare share={share} page={page} agent={agent} words={words} place={place} />}
    </div>
  );
}

/** The agent the page names, marked where the factory hires it, with Hire and Fire beside it. */
function AgentLine({ page, agent, place }: { page: WorkflowStepPage; agent: string | null; place: PagePlace }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <Body size="medium" data-step-agent className="min-w-0">
        {agent === null ? (
          "This step's file names no agent."
        ) : (
          <>
            <AgentLink from={page.from} name={agent} place={place} className="font-mono text-on-surface" />
            {page.hired && page.factory && (
              <span data-hired={page.factory} className="text-on-surface-variant">
                {' '}
                hired by {page.factory}
              </span>
            )}
          </>
        )}
      </Body>
      <StepHire from={page.from} workflow={page.workflow} step={page.step} place={place} />
    </div>
  );
}

/** With no factory picked, each factory that hires into the step, linked to this page in that factory. */
function HiredIn({ page }: { page: WorkflowStepPage }) {
  if (page.factory || page.hiredIn.length === 0) return null;
  return (
    <Body size="medium" className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      Hired into this step by:
      {page.hiredIn.map((hire) => (
        <RouteLink
          key={hire.factory}
          {...workflowLink({ factory: hire.factory }, page.from, page.workflow, page.step)}
          data-hired-in={hire.factory}
          className={LINK}
        >
          {hire.factory}
          <span className="text-on-surface-variant"> ({hire.agent})</span>
        </RouteLink>
      ))}
    </Body>
  );
}

/** The agent's keys beside the step's overrides, which the page serves; its role and what a step may override come with its own read. */
function Facts({ page, read }: { page: WorkflowStepPage; read: AgentRead | undefined }) {
  return (
    <Body size="medium" component="div" className="contents">
      <dl className="grid gap-x-6 gap-y-1 @3xl:grid-cols-[max-content_minmax(0,1fr)]">
        {read?.role && <Fact term="Role" value={read.role} />}
        {page.settings.map((row) => (
          <Fact
            key={row.key}
            term={row.key}
            value={row.agentValue ?? row.value ?? '—'}
            beside={row.from === 'step' && row.agentValue !== null ? row : undefined}
          />
        ))}
        {read && <Fact term="A step may override" value={read.overridable ?? 'nothing'} />}
      </dl>
    </Body>
  );
}

/** What the agent itself gives the step: its skills, its servers, its instructions with Read, and its fence by tool. */
function AgentShare({
  share,
  page,
  agent,
  words,
  place,
}: {
  share: NonNullable<WorkflowStepPage['shares']['agent']>;
  page: WorkflowStepPage;
  agent: string | null;
  words: number | null;
  place: PagePlace;
}) {
  return (
    <>
      <Pane title="Skills" note="The agent's own skills.">
        {share.skills.length === 0 ? (
          <Body size="medium" colorRole="on-surface-variant">
            It gives none.
          </Body>
        ) : (
          <SkillList skills={share.skills} place={place} />
        )}
      </Pane>
      <Pane title="MCP" note="The agent's own servers.">
        {share.mcp.length === 0 ? (
          <Body size="medium" colorRole="on-surface-variant">
            It loads none.
          </Body>
        ) : (
          <ServerList servers={share.mcp} />
        )}
      </Pane>
      <Pane title="Instructions">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Body size="medium" className="tabular-nums">
            {words ?? 0} words
          </Body>
          {page.layers.instructions && (
            <LayerRead title={`${agent}'s instructions`} about={`${agent} · ${words ?? 0} words`} text={page.layers.instructions} />
          )}
        </div>
      </Pane>
      <Pane title="Tools" note="The agent's own fence.">
        <RuleSections rules={share.rules} />
      </Pane>
    </>
  );
}

/** One fact of the agent: its term and value, and where the step's file sets its own beside it. */
function Fact({ term, value, beside }: { term: string; value: string; beside?: WorkflowStepPage['settings'][number] | undefined }) {
  return (
    <>
      <dt className="text-on-surface-variant">{term}</dt>
      <dd className="min-w-0 font-mono break-words">
        {value}
        {beside && <span className="text-on-surface-variant"> · the step says {beside.value}</span>}
      </dd>
    </>
  );
}
