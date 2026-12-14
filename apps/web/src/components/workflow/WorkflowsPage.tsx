import type { ReactNode } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Clock, Zap } from 'lucide-react';
import { RouteLink } from '../agent/AgentParts';
import { ListFilter, NothingMatches } from '../filter/ListFilter';
import { FactoryTags } from '../factory/FactoryTag';
import { FromBadge, Unplaced, YoursFolder } from './WorkflowParts';
import { BuiltinTag } from '../library/BuiltinTag';
import { CutFrame, Glyph, GraphMark, MarkLegend, markWidthOf } from '@/components/look';
import { factoriesQuery, factoryTriggersQuery } from '@/lib/api/factories';
import { gatesOf } from '@/lib/stepTags';
import { startsOf, type Start } from '@/lib/triggers';
import { workflowsInQuery, workflowsQuery, type PagePlace, type Place, type WorkflowRow } from '@/lib/api/workflows';
import { listPlace, workflowFactories } from '@/lib/factories';
import { workflowLink, workflowsLink } from '@/lib/factoryAddress';
import { matches, useFilterText } from '@/lib/listFilter';
import { cn } from '@/lib/utils';
import { focusRing } from '@/components/ui/ds/utils';

const LINK = 'underline underline-offset-2';

/** The way out of a factory's list: the Workflows page with no factory picked. */
export const everyFactory = (
  <Link to="/workflows" search={{}} replace className={LINK}>
    Show every factory&apos;s
  </Link>
);

/**
 * The workflows of the address's place (`listPlace`), a card each, linked to its page, three to a row on a wide page, two and one as it
 * narrows. With no factory picked, or the default one, every workflow the repository carries, then yours; with a factory's path, what
 * the api lists in it on its repository; and where it lists nowhere — several repositories and none named, no such factory, a file that
 * does not read — why, with the way out (`Unplaced`). A listed place is filtered by the address's `query` (`?q=`) as a person types,
 * each keystroke handed to `onQuery`. A line says what a workflow is, and an (i) beside it opens the legend of the marks.
 */
export function WorkflowsPage({ place: address, query, onQuery }: { place: PagePlace; query: string; onQuery: (query: string) => void }) {
  const { data: factories } = useQuery(factoriesQuery);
  const where = listPlace(address, factories ?? []);
  const [text, setText] = useFilterText(query, onQuery);
  const filter = { text, onClear: () => setText('') };

  return (
    <article className="space-y-6">
      <p className="min-w-0 text-body-medium text-on-surface-variant">
        A workflow is a series of steps. Agents do the steps; some{' '}
        <span className="whitespace-nowrap">
          wait for you.
          <span className="ml-1 inline-flex align-middle">
            <MarkLegend />
          </span>
        </span>
      </p>
      {(where.kind === 'every' || where.kind === 'in') && <ListFilter label="Filter workflows" text={text} onText={setText} />}
      {where.kind === 'every' && <Every address={address} filter={filter} />}
      {where.kind === 'in' && <InFactory place={where.place} address={address} filter={filter} />}
      <Unplaced
        where={where}
        back={everyFactory}
        onRepo={(repo, name) => (
          <Link {...workflowsLink({ ...address, repo })} className={`font-mono ${LINK}`}>
            {name}
          </Link>
        )}
      />
    </article>
  );
}

/** What a card spends beside its mark: its padding, and the frame's cut edge. */
const CARD_SPEND = 40;

/** The least a card is wide, in rem: three of them stand in a row only on a page that holds them. */
const CARD_LEAST = '20rem';

/** The room the widest mark among `workflows` needs, in pixels, with its card's own; none for a workflow that does not read. */
const roomFor = (workflows: readonly WorkflowRow[], starts: (name: string) => readonly Start[]) =>
  Math.max(
    0,
    ...workflows.map((one) =>
      one.error ? 0 : markWidthOf({ graph: one.graph, gates: gatesOf(one.steps) }, 's', kindsOf(starts(one.name))) + CARD_SPEND,
    ),
  );

/** The kinds of start a list of them holds, each once. */
const kindsOf = (starts: readonly Start[]) => [...new Set(starts.map((one) => one.kind))];

/**
 * The grid the cards stand in, by the room the page has and the room its widest mark needs (`need`, in pixels): never a card narrower
 * than its widest mark at S, so it is drawn whole; one column on a narrow page, two as it widens, three at most.
 */
function Cards({ children, need }: { children: ReactNode; need: number }) {
  const least = `min(100%, max(${need}px, ${CARD_LEAST}, calc((100% - 2rem) / 3 - 1px)))`;
  return (
    <div data-cards className="grid gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${least}, 1fr))` }}>
      {children}
    </div>
  );
}

/** The page's filter, as each list reads it: what it holds, and how it is cleared. */
type Filter = { text: string; onClear: () => void };

/** The workflows of `all` the filter keeps, by name and description. */
const kept = (all: readonly WorkflowRow[], { text }: Filter) => all.filter((one) => matches(text, one.name, one.description));

/**
 * Every workflow read with no factory that the filter keeps, each tagged with the factories it is in (`workflowFactories`), linked to
 * their Runs — nothing while they are unread or for one in none; or, with none at all, how one is added; or, where the filter keeps
 * none, that nothing matches.
 */
function Every({ address, filter }: { address: PagePlace; filter: Filter }) {
  const { data: all } = useSuspenseQuery(workflowsQuery);
  const { data: factories } = useQuery(factoriesQuery);
  const shown = kept(all, filter);
  return (
    <>
      {all.length > 0 && shown.length === 0 && <NothingMatches {...filter} />}
      <Cards need={roomFor(shown, () => [])}>
        {shown.map((workflow) => (
          <WorkflowCard
            key={`${workflow.from}:${workflow.name}`}
            workflow={workflow}
            address={address.factory ? { factory: address.factory } : {}}
            tags={workflowFactories(workflow, factories ?? [])}
            library
          />
        ))}
      </Cards>
      {all.length === 0 && (
        <p className="text-body-medium text-on-surface-variant">
          No workflows. Add a folder of steps under <YoursFolder /> — <code className="font-mono text-body-small">dev/implement.md</code>,
          say — or pick a factory to list its repository&apos;s.
        </p>
      )}
    </>
  );
}

/**
 * The workflows the api lists in `place`, a factory on one of its repositories, that the filter keeps, each tagged with that factory
 * alone and reached at `address`, the page's own; or, where the api lists none there, that no workflow is in the factory, and how to
 * show every factory's; or, where the filter keeps none, that nothing matches.
 */
function InFactory({ place, address, filter }: { place: Place; address: PagePlace; filter: Filter }) {
  const { data: listed } = useSuspenseQuery(workflowsInQuery(place));
  const { data: triggers } = useQuery({ ...factoryTriggersQuery(place.factory), enabled: listed.length > 0 });
  const shown = kept(listed, filter);
  return (
    <>
      {listed.length === 0 && (
        <p data-filtered-out className="text-body-medium text-on-surface-variant">
          No workflow is in the factory <span className="font-mono">{place.factory}</span>. {everyFactory}.
        </p>
      )}
      {listed.length > 0 && shown.length === 0 && <NothingMatches {...filter} />}
      <Cards need={roomFor(shown, (name) => startsOf(name, triggers ?? []))}>
        {shown.map((workflow) => (
          <WorkflowCard
            key={`${workflow.from}:${workflow.name}`}
            workflow={workflow}
            address={address}
            tags={[]}
            factory={place.factory}
            starts={startsOf(workflow.name, triggers ?? [])}
          />
        ))}
      </Cards>
    </>
  );
}

/** The height of the band a card's mark is drawn in, the same on every card so the rows of a grid line up. */
const MARK_BAND = 'h-[140px]';

/** Where the first row of a card's mark stands in its band, in pixels from the band's top: every card's marks stand at one height. */
const MARK_ROW = 56;

/** The agents a workflow's steps are worked by, each once, with the model of the first step that names one: `planner · opus`. */
const agentsOf = (steps: WorkflowRow['steps']) => {
  const seen = new Map<string, string>();
  for (const step of steps) {
    const agent = step.hired ?? step.spec.agent;
    if (agent && !seen.has(agent)) seen.set(agent, step.spec.model ?? '');
  }
  return [...seen].map(([agent, model]) => (model ? `${agent} · ${model}` : agent));
};

/** A card's foot: its agents with their models, what it needs, and what starts it, a bolt with a selector or a clock with a schedule. */
function CardFoot({
  agents,
  needs,
  starts,
}: {
  agents: readonly string[];
  needs: ReadonlyArray<{ name: string }>;
  starts: readonly Start[];
}) {
  return (
    <footer data-card-foot className="mt-auto flex min-w-0 flex-col gap-1 text-body-small text-on-surface-variant">
      {agents.length > 0 && (
        <p className="truncate" title={agents.join(', ')}>
          {agents.join(', ')}
        </p>
      )}
      {needs.length > 0 && (
        <p className="truncate" title={needs.map((need) => need.name).join(', ')}>
          Needs {needs.map((need) => need.name).join(', ')}
        </p>
      )}
      {starts.map((one) => (
        <p key={`${one.kind}:${one.words}`} data-card-start={one.kind} className="flex min-w-0 items-center gap-1.5">
          {one.kind === 'cards' ? (
            <Zap size={14} aria-hidden="true" className="shrink-0" />
          ) : (
            <Clock size={14} aria-hidden="true" className="shrink-0" />
          )}
          <span className="truncate" title={one.words}>
            {one.words}
          </span>
        </p>
      ))}
    </footer>
  );
}

/**
 * A workflow's card in a cut frame, each part at a height of its own so a row of cards lines up: its glyph and name, linked to its page at
 * `address`, where it is read from (yours, or on the library list every origin) and, on the library list (`library`), the factories in
 * `tags`, each linked to its Runs; its description, two lines at most; its shape drawn by GraphMark at S, centred in a band of one height,
 * or, for one that does not read, a line saying so; and its foot: its agents with their models, what it needs, and what `starts` it, a
 * bolt with a trigger's selector or a clock with a schedule in words, only where one targets it.
 */
function WorkflowCard({
  workflow,
  address,
  tags,
  factory,
  library = false,
  starts = [],
}: {
  workflow: WorkflowRow;
  address: PagePlace;
  tags: readonly string[];
  factory?: string;
  library?: boolean;
  starts?: readonly Start[];
}) {
  const { name, from, description, error, steps } = workflow;
  const needs = workflow.needs ?? [];
  const agents = agentsOf(steps);
  const kinds = kindsOf(starts);
  return (
    <section aria-label={`Workflow ${name}`} data-from={from} data-workflow-card className="min-w-0">
      <CutFrame size={24} className="h-full">
        <div className="flex h-full flex-col gap-3 p-4">
          <header data-card-name className="flex h-7 min-w-0 items-center gap-2">
            <Glyph name="workflows" className="size-5 shrink-0 text-on-surface-variant" />
            <h2 className="min-w-0 truncate font-mono text-body-large font-semibold">
              <RouteLink
                {...workflowLink(address, from, name)}
                className={cn('underline decoration-outline underline-offset-2 hover:decoration-on-surface', focusRing())}
              >
                {name}
              </RouteLink>
            </h2>
            {(library || from === 'user') && <FromBadge from={from} factory={factory} />}
            {!library && from === 'builtin' && <BuiltinTag kind="workflow" name={name} />}
            {library && <FactoryTags names={tags} linked />}
          </header>
          <p
            data-card-description
            title={description ?? undefined}
            className={cn('line-clamp-2 h-10 text-body-medium', !description && 'text-on-surface-variant')}
          >
            {description ?? 'No description: its page says why it cannot start.'}
          </p>
          <div data-card-mark className={cn('flex min-w-0 items-start justify-center', MARK_BAND)}>
            {error ? (
              <p data-refusal className="line-clamp-3 text-body-small text-failure">
                Does not read as a workflow, so it cannot start: its page says why.
              </p>
            ) : (
              <GraphMark size="s" workflow={{ graph: workflow.graph, gates: gatesOf(steps) }} starts={kinds} rowAt={MARK_ROW} />
            )}
          </div>
          <CardFoot agents={agents} needs={needs} starts={starts} />
        </div>
      </CutFrame>
    </section>
  );
}
