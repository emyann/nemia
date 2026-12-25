import type { Template } from 'objects';
import type { Factory } from '@/lib/api/factories';
import { RankWord } from '@/components/agent/RankWord';
import { Body, Label } from '@/components/ui/ds';
import { type AppliedAgent, hireRows } from './model';
import { NodeLink, ViewHead } from './parts';

/** One line of the definition list: a term and what it says; stacked while the room is narrow. */
function Line({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 @md/page:flex-row @md/page:gap-4" data-agent-line={term}>
      <Label size="medium" component="dt" className="text-on-surface-variant @md/page:w-28 @md/page:shrink-0">
        {term}
      </Label>
      <Body size="medium" component="dd" className="min-w-0 wrap-anywhere">
        {children}
      </Body>
    </div>
  );
}

/**
 * The inspector's view of an agent: its role and description, its model and effort, its skills, and the steps it is hired into
 * (the factory's hires beside the template's).
 * @param props.agent The agent, as the factory applied it.
 * @param props.template The template, for its hires.
 * @param props.factory The factory, whose hires may differ.
 */
export function AgentView({ agent, template, factory }: { agent: AppliedAgent; template: Template; factory: Factory }) {
  const name = agent.metadata.name;
  const into = hireRows(template, factory).filter((r) => r.agent === name);
  const keys = agent.spec.keys ?? {};
  return (
    <div className="flex min-w-0 flex-col gap-4" data-template-view="agent" data-agent={name}>
      <ViewHead
        factory={factory.name}
        label="Agent"
        trail={[
          { node: 'template', name: template.metadata.name },
          { node: 'agents', name: 'Agents' },
        ]}
        title={agent.spec.role == null ? name : `${name}, ${agent.spec.role.toLowerCase()}`}
      >
        {agent.spec.description ?? undefined}
      </ViewHead>
      <dl className="flex flex-col gap-3">
        <Line term="Model">
          <span className="font-mono">
            {keys.model ?? '—'} ·{' '}
            <RankWord scale="effort" word={keys.effort} harness={keys.harness} model={keys.model}>
              {keys.effort ?? '—'}
            </RankWord>
          </span>
        </Line>
        <Line term="Skills">{agent.spec.skills ?? '—'}</Line>
        <Line term="Hired into">
          {into.length === 0 ? (
            'No step'
          ) : (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {into.map((r) => (
                <NodeLink key={r.at} factory={factory.name} node={`step:${r.at}`}>
                  <span className="font-mono">{r.at}</span>
                </NodeLink>
              ))}
            </span>
          )}
        </Line>
      </dl>
    </div>
  );
}
