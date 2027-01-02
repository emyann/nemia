import type { ReactNode } from 'react';
import type { AgentListing, AgentRoleKey } from '../../lib/api/agents.ts';
import type { PagePlace } from '../../lib/api/workflows.ts';
import { fromWord } from '../../lib/factories';
import { definitionLink } from '../../lib/factoryAddress';
import { Skills, UsedBy } from './AgentParts';
import { AgentFace, FromBadge, RouteLink, FactoryTags, BuiltinTag } from '@/components/look';
import { RankWord } from './RankWord';
import { personOf } from '@/lib/agentName';
import { cn } from '@/lib/utils';
import { focusRing } from 'ui/ds/utils';

/** The keys a character card shows, as its stats: what its sessions think with, how hard, and where they run. */
const STATS: readonly AgentRoleKey[] = ['model', 'effort', 'harness'];

/**
 * One agent as a character card: its face large on its own plate, its name as a person's with the job it holds, what it is for, what it
 * can do, its model, effort and harness where it sets them, the factories it fills a step in, each linked to its Runs — nothing for none,
 * or where the listing does not say — and the nodes that name it. The whole card opens the agent's page, where every other key, the skills
 * it gives and what becomes of Claude Code's own prompt are; its name is the link there, stretched over the card, and the factories' and
 * the nodes' links sit above it. `foot`, where given, is drawn last, above the link too: what the page does with the card. A factory's
 * own agent is read in the factory `place` names, which alone serves its page.
 */
export function AgentCard({
  agent,
  place = {},
  foot,
}: {
  agent: Omit<AgentListing, 'body' | 'beside' | 'source'> & { factories?: readonly string[] };
  place?: PagePlace;
  foot?: ReactNode;
}) {
  return (
    <section
      aria-label={`Agent ${agent.name}`}
      data-agent={agent.name}
      data-from={agent.from}
      data-agent-card
      className={cn(
        'relative flex h-full flex-col overflow-hidden bg-surface-container-low text-on-surface shadow-sm ring-1 ring-on-surface/10 transition-shadow hover:shadow-md hover:ring-on-surface/20',
        focusRing({ className: 'has-[[data-card-link]:focus-visible]:outline-solid' }),
      )}
    >
      <div className="flex justify-center bg-surface-container-highest pt-6 pb-4">
        <AgentFace name={agent.name} size={112} follows plate className="drop-shadow-sm" />
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pt-3 pb-4">
        <header className="flex flex-col items-center gap-1 text-center">
          <h3 className="text-title-medium leading-tight">
            <RouteLink
              {...definitionLink('agent', agent.from, agent.name, place)}
              data-card-link
              className="focus-visible:outline-none after:absolute after:inset-0"
            >
              {personOf(agent.name)}
            </RouteLink>
          </h3>
          <p data-agent-role className="text-body-small text-on-surface-variant">
            {agent.role ?? 'No role yet'} · <span className="font-mono">{agent.name}</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-1">
            {agent.from === 'builtin' ? (
              <BuiltinTag kind="agent" name={agent.name} className="relative z-10" />
            ) : (
              <FromBadge word={fromWord(agent.from)} data-from={agent.from} />
            )}
            <FactoryTags names={agent.factories ?? []} linked className="relative z-10" />
          </div>
        </header>
        {agent.description && <p className="text-center text-body-medium text-on-surface">{agent.description}</p>}
        {agent.error === null &&
          (agent.cardError !== null ? (
            <p data-card-error className="font-mono text-body-small break-words text-failure">
              {agent.cardError}
            </p>
          ) : (
            <Skills skills={agent.card} compact className="space-y-2" />
          ))}
        {agent.error !== null ? (
          <p className="font-mono text-body-small break-words text-failure">{agent.error}</p>
        ) : (
          <Stats keys={agent.keys} />
        )}
        <UsedBy listing={agent} className="relative z-10 mt-auto border-t border-outline-variant pt-3" />
      </div>
      {foot !== undefined && (
        <div className="relative z-10 flex flex-wrap items-center gap-2 border-t border-outline-variant px-4 py-3">{foot}</div>
      )}
    </section>
  );
}

/** A card's stats: the model, effort and harness its agent sets, each named, in that order; nothing where it sets none of them. */
function Stats({ keys }: { keys: AgentListing['keys'] }) {
  const set = STATS.filter((key) => keys[key] !== undefined);
  if (!set.length) return null;
  return (
    <dl data-agent-stats className="flex flex-wrap gap-1.5 text-body-small leading-none">
      {set.map((key) => (
        <div key={key} className="flex items-center gap-1 bg-surface-container-highest px-1.5 py-1">
          <dt className="text-on-surface-variant">{key}</dt>
          <dd className="font-mono font-medium text-on-surface">
            {key === 'effort' ? <RankWord scale="effort" word={keys.effort} harness={keys.harness} model={keys.model} /> : keys[key]}
          </dd>
        </div>
      ))}
    </dl>
  );
}
