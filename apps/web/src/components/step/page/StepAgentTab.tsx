import { useQuery } from '@tanstack/react-query';
import { Body } from '@/components/ui/ds';
import { agentQuery } from '@/lib/api/agents';
import type { PagePlace, WorkflowStepPage } from '@/lib/api/workflows';
import { AgentLink } from '../../agent/AgentParts';
import { StepHire } from '../StepHire';
import { LayerRead } from './LayerRead';
import { Pane } from './Pane';
import { SkillList } from './StepOwn';
import { RuleSections } from './StepTools';

/**
 * The agent a page names: the one the factory hires, else the one its file's `agent:` key names; null for none.
 * @param page The step's page.
 */
export const agentOf = (page: WorkflowStepPage) =>
  (page.factory && page.hired) || (page.keys.find((row) => row.key === 'agent')?.value ?? null);

/**
 * The step's agent as hired: its role and keys beside the step's overrides, what a step may override, its own skills, its instructions
 * with Read, and its own fence by tool; Hire and Fire beside it. The agent's own page is read with no suspense: where it is pending or
 * unread, what the step's page serves is still drawn.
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
        {read && (
          <Body size="medium" component="div" className="contents">
            <dl className="grid gap-x-6 gap-y-1 @3xl:grid-cols-[max-content_minmax(0,1fr)]">
              {read.role && <Fact term="Role" value={read.role} />}
              {page.settings.map((row) => (
                <Fact
                  key={row.key}
                  term={row.key}
                  value={row.agentValue ?? row.value ?? '—'}
                  beside={row.from === 'step' && row.agentValue !== null ? row : undefined}
                />
              ))}
              <Fact term="A step may override" value={read.overridable ?? 'nothing'} />
            </dl>
          </Body>
        )}
      </Pane>
      {share && (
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
      )}
    </div>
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
