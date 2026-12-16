import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { FromYourLibrary, useFactoryAgentAdds } from './FromYourLibrary';
import { AgentCard } from './AgentCard';
import { SkillLink } from './AgentParts';
import { personOf } from '@/lib/agentName';
import { ListFilter, NothingMatches } from '../filter/ListFilter';
import { Button } from '@/components/ui/ds';
import { agentsQuery, factoryAgentsQuery, type LibraryAgent } from '@/lib/api/agents';
import { skillsQuery, type SkillPlace } from '@/lib/api/skills';
import { matches, useFilterText } from '@/lib/listFilter';
import { PLACE_LABELS } from '@/lib/skills';
import type { PagePlace } from '@/lib/api/workflows';

/**
 * A factory's Agents page: the Agents page with the factory's own agents listed first, under the factory's name.
 */
export function FactoryAgentsPage({ factory, query, onQuery }: { factory: string; query: string; onQuery: (query: string) => void }) {
  const { data: agents } = useSuspenseQuery(factoryAgentsQuery(factory));
  return <AgentsPage query={query} onQuery={onQuery} own={{ factory, agents }} />;
}

/**
 * The skill places a filter keeps: each with the skills it matches, and where something is typed, only the places that keep one.
 * @param places The places the skills are read by, or undefined while they are read.
 * @param text The filter's text.
 */
const keptPlacesOf = (places: readonly SkillPlace[] | undefined, text: string) => {
  const matched = places?.map((place) => ({
    ...place,
    skills: place.skills.filter((one) => matches(text, one.name, one.entry?.description)),
  }));
  return text.trim() === '' ? matched : matched?.filter((place) => place.skills.length > 0);
};

/** How many agents the page lists besides the factory's own: the added ones on a factory's page, yours on the store's. */
const listedCount = (own: unknown, added: readonly unknown[], yours: readonly unknown[]) => (own ? added.length : yours.length);

/**
 * Your agents, beside the workflows, which the board writes: the default factory works on no repository, so a repository's agents are
 * read on their own pages in the factory that works on it, never listed here. An agent is one kind of thing a workflow's node may have
 * attached — what that node's work is told first and runs with — and each lists the nodes that name it. Then the skills an agent can be
 * given, by place, each linked to its page. Both lists are filtered by the address's `query`
 * (`?q=`) as a person types, each keystroke handed to `onQuery`: while it holds a text, a list it keeps nothing of is not drawn, and
 * where it keeps nothing of any, once the skills are read, the page says nothing matches. On a factory's page, `own` holds the factory's
 * own agents, listed first under its name and filtered the same way; and *From your library*, the agents the factory added, replaces
 * *Yours*: each a card with Remove (held while a step of the factory runs it), with Add an agent to add one (`FromYourLibrary`).
 */
export function AgentsPage({
  query,
  onQuery,
  own,
}: {
  query: string;
  onQuery: (query: string) => void;
  own?: { factory: string; agents: readonly LibraryAgent[] };
}) {
  const { data: agents } = useSuspenseQuery(agentsQuery);
  const { data: skills } = useQuery(skillsQuery);
  const [text, setText] = useFilterText(query, onQuery);
  const filtering = text.trim() !== '';
  const kept = (a: LibraryAgent) => matches(text, a.name, a.description) || matches(text, personOf(a.name));
  const yours = agents.filter((a) => a.from === 'user').filter(kept);
  const factoryOwn = own?.agents.filter(kept) ?? [];
  const adds = useFactoryAgentAdds(own?.factory, agents, text, kept);
  const keptPlaces = keptPlacesOf(skills, text);
  const nothing = filtering && factoryOwn.length === 0 && listedCount(own, adds.kept, yours) === 0 && keptPlaces?.length === 0;

  return (
    <article className="space-y-8">
      <div className="flex flex-wrap justify-end gap-2">
        <Button href="/agents/new" variant="outlined" icon={Plus}>
          New agent
        </Button>
        <Button href="/agents/skills/new" variant="outlined" icon={Plus}>
          New skill
        </Button>
      </div>

      <ListFilter label="Filter" text={text} onText={setText} />
      {nothing && <NothingMatches text={text} onClear={() => setText('')} />}
      {own && (!filtering || factoryOwn.length > 0) && (
        <Place title={own.factory} agents={factoryOwn} place={{ factory: own.factory }} empty="No agents." />
      )}
      {own && adds.shown && <FromYourLibrary factory={own.factory} agents={agents} adds={adds.kept} state={adds.read} />}
      {!own && (!filtering || yours.length > 0) && <Place title="Yours" agents={yours} empty="No agents." />}
      {keptPlaces && keptPlaces.length > 0 && <SkillPlaces places={keptPlaces} />}
    </article>
  );
}

/** One place's agents, a card each with the factories it fills a step in, linked in `place`; `empty` where it has none. */
function Place({
  title,
  agents,
  empty,
  place,
}: {
  title: string;
  agents: readonly LibraryAgent[];
  empty: React.ReactNode;
  place?: PagePlace;
}) {
  return (
    <section aria-label={title} className="space-y-3">
      <h2 className="text-title-small">{title}</h2>
      {agents.length ? (
        <ul className="grid gap-4 @md/page:grid-cols-2 @5xl/page:grid-cols-3">
          {agents.map((agent) => (
            <li key={`${agent.from}:${agent.name}`}>
              <AgentCard agent={agent} {...(place && { place })} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-medium text-on-surface-variant">{empty}</p>
      )}
    </section>
  );
}

/**
 * The skills an agent can be given, one list a place in the order an agent of yours finds a name: your library, which the board writes, the
 * repository's and Nemia's, which it reads. Each is linked to its page, which says who gives it and
 * what it costs a turn.
 */
function SkillPlaces({ places }: { places: readonly SkillPlace[] }) {
  return (
    <section id="skills" aria-label="Skills" className="space-y-4">
      <h2 className="text-title-small">Skills</h2>
      {places.map((place) => (
        <section key={place.from} aria-label={`Skills: ${PLACE_LABELS[place.from]}`} data-skill-place={place.from} className="space-y-2">
          <h3 className="text-label-medium text-on-surface-variant uppercase">{PLACE_LABELS[place.from]}</h3>
          {place.skills.length ? (
            <ul className="grid gap-x-6 gap-y-1.5 @3xl/page:grid-cols-2">
              {place.skills.map((skill) => (
                <li key={skill.name} data-skill-row={skill.name} className="min-w-0 text-body-small leading-snug">
                  <SkillLink from={skill.from} name={skill.name} className="font-medium text-on-surface" />{' '}
                  {skill.error !== null ? (
                    <span className="text-failure">unreadable</span>
                  ) : (
                    <span className="text-on-surface-variant">{skill.entry?.description}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-small text-on-surface-variant">{place.from === 'user' ? 'No skills.' : 'None'}</p>
          )}
        </section>
      ))}
    </section>
  );
}
