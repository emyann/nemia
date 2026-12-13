import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { StatsAgents as AgentsRead } from 'objects';
import { useAskNemia } from '@/components/frame/HerSheet';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutField, CutFrame, CutPress, Reading, Sticker, TextLink } from '@/components/look';
import { Body, GridList, GridListItem, Headline, Label, Skeleton, Title } from '@/components/ui/ds';
import { statsViewQuery } from '@/lib/api/stats';
import { dayWords } from '@/lib/instant';
import { dollars } from '@/lib/money';
import { statsSearch } from '@/lib/routeLoads';
import { RANGE_WORDS, reviewAccessQuestion, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { agentShownOf, editedOnOf } from '@/lib/statsAgents';

/** One row of the view that names an agent. */
type AgentRow = AgentsRead['agents'][number] & { agent: string };

/** `1 time`, `2 times`. */
const times = (count: number) => `${count} ${count === 1 ? 'time' : 'times'}`;

/** `1 run`, `2 runs`. */
const runs = (count: number) => `${count} ${count === 1 ? 'run' : 'runs'}`;

/** A figure a try, to two places, or a dash where none was measured. */
const perTry = (figure: number | null) => (figure === null ? '—' : figure.toFixed(2));

/** One figure of a card: its label, the figure, and the same figure the window before. */
function Figure({ label, figure, before, big }: { label: string; figure: string; before: string; big?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label size="small" component="span" className="uppercase text-on-surface-variant">
        {label}
      </Label>
      {big === true ? (
        <Title size="medium" component="p" className="m-0 font-brand">
          {figure}
        </Title>
      ) : (
        <Body size="large" component="p" className="m-0 font-mono">
          {figure}
        </Body>
      )}
      <Body size="small" className="m-0 break-words text-on-surface-variant">
        {before}
      </Body>
    </div>
  );
}

/** A card of an agent: its name, the steps it fills, its four figures beside the window before, and when it was edited. */
function AgentCard({
  row,
  factory,
  range,
  edited,
  selected,
}: {
  row: AgentRow;
  factory: string;
  range: StatsRange;
  edited: string | null;
  selected: boolean;
}) {
  const word = RANGE_WORDS[range].before;
  const before = row.before;
  const said = (figure: string | null) => (before === null || figure === null ? `none ${word}` : `${figure} ${word}`);
  return (
    <GridListItem id={row.agent} textValue={row.agent} data-stats-agent={row.agent} className="block data-focus-visible:after:content-none">
      <CutField
        size={16}
        ground={selected ? 'bg-surface-container-high' : 'bg-surface-container-low group-hover/grid-list-item:bg-surface-container'}
      >
        <div className="flex min-w-0 flex-col gap-3 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <Title size="medium" component="h3" className="m-0 break-words">
              <TextLink to="/factories/$factory/agents/$agent" params={{ factory, agent: row.agent }}>
                {row.agent}
              </TextLink>
            </Title>
            <Body size="small" className="m-0 break-words text-on-surface-variant">
              {row.steps.join(', ')}
            </Body>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <Figure label="Tries" figure={String(row.tries)} before={said(before === null ? null : String(before.tries))} big />
            <Figure label="Spend" figure={dollars(row.costUsd)} before={said(before === null ? null : dollars(before.costUsd))} big />
            <Figure
              label="Blocked a try"
              figure={perTry(row.deniedPerTry)}
              before={said(before === null ? null : perTry(before.deniedPerTry))}
            />
            <Figure
              label="Skills a try"
              figure={perTry(row.skillsPerTry)}
              before={said(before === null ? null : perTry(before.skillsPerTry))}
            />
          </div>
          <Body size="small" className="m-0 border-t border-outline-variant pt-3 text-on-surface-variant">
            {edited === null ? 'not edited' : `edited ${dayWords(edited)}`}
          </Body>
        </div>
      </CutField>
    </GridListItem>
  );
}

/** How a line says the blocked figure now against the window before. */
function blockedSentence(row: AgentRow, range: StatsRange) {
  const { now, before } = RANGE_WORDS[range];
  const figure = row.deniedPerTry;
  if (figure === null) return `No blocked action was measured ${now}.`;
  const earlier = row.before?.deniedPerTry ?? null;
  if (earlier === null) return `Blocked ${figure.toFixed(2)} times a try ${now}; nothing counted ${before}.`;
  const trend = figure > earlier ? `up from ${earlier.toFixed(2)}` : figure < earlier ? `down from ${earlier.toFixed(2)}` : `as ${before}`;
  return `Blocked ${figure.toFixed(2)} times a try ${now}, ${trend}.`;
}

/** A call refused, its count, and the commands refused under it. */
function Denials({ row, range }: { row: AgentRow; range: StatsRange }) {
  return (
    <div className="flex flex-col gap-1">
      <Label size="small" component="h3" className="m-0 uppercase">
        Most blocked
      </Label>
      {row.denials.length === 0 ? (
        <Body size="small" className="m-0 text-on-surface-variant">
          Nothing was blocked {RANGE_WORDS[range].now}.
        </Body>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {row.denials.map((denial) => (
            <li key={denial.call} data-stats-denial={denial.call} className="flex flex-col gap-1 border-t border-outline-variant py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <Body size="medium" component="span" className="min-w-0 break-words font-medium">
                  {denial.call}
                </Body>
                <Body size="small" component="span" className="text-on-surface-variant">
                  {times(denial.count)}, {runs(denial.runs)}
                </Body>
              </div>
              {denial.commands.map((command) => (
                <Body key={command.command} size="small" className="m-0 break-all font-mono text-on-surface-variant">
                  {command.command} · {times(command.count)}, {runs(command.runs)}
                </Body>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The skills the agent loaded, each against the tries it was offered. */
function Skills({ row, range }: { row: AgentRow; range: StatsRange }) {
  const loaded = row.skills.filter((skill) => skill.tries > 0);
  return (
    <div className="flex flex-col gap-1">
      <Label size="small" component="h3" className="m-0 uppercase">
        Skills loaded
      </Label>
      {loaded.length === 0 ? (
        <Body size="small" className="m-0 text-on-surface-variant">
          No skill was loaded {RANGE_WORDS[range].now}.
        </Body>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {loaded.map((skill) => (
            <li key={skill.skill} className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-outline-variant py-2">
              <Body size="medium" component="span" className="min-w-0 break-words">
                {skill.skill}
              </Body>
              <Body size="small" component="span" className="text-on-surface-variant">
                {skill.offered === null
                  ? `${skill.tries} ${skill.tries === 1 ? 'try' : 'tries'}`
                  : `${skill.tries} of ${skill.offered} tries`}
              </Body>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The selected agent beside the cards: its figures, how it was blocked, the calls and commands refused, its skills, Review access. */
function AgentPanel({
  row,
  factory,
  range,
  span,
  edited,
}: {
  row: AgentRow;
  factory: string;
  range: StatsRange;
  span: StatsTabProps['span'];
  edited: string | null;
}) {
  const ask = useAskNemia();
  return (
    <aside data-stats-panel data-stats-agent-panel={row.agent} className="min-w-0 @container/panel">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              Agent
            </Label>
            <Headline size="large" component="h2" className="m-0 break-words font-brand">
              {row.agent}
            </Headline>
            <Body size="small" className="m-0 break-words text-on-surface-variant">
              {row.steps.join(', ')} · {edited === null ? 'not edited' : `edited ${dayWords(edited)}`}
            </Body>
          </div>
          <div className="flex flex-wrap gap-3">
            <Sticker hue="ink" label="Tries">
              {row.tries}
            </Sticker>
            <Sticker hue="ink" label="Spend">
              {dollars(row.costUsd)}
            </Sticker>
          </div>
          <Body size="small" className="m-0">
            {blockedSentence(row, range)}
            {edited === null ? '' : ` It was edited on ${dayWords(edited)}.`}
          </Body>
          <Denials row={row} range={range} />
          <Skills row={row} range={range} />
          <div className="flex flex-col gap-2 bg-surface-container-high p-4">
            <Body size="small" className="m-0 text-on-surface-variant">
              Nemia proposes the narrowest permission for each blocked action, for you to accept or refuse.
            </Body>
            <div className="flex flex-wrap items-center gap-3">
              <CutPress onPress={() => ask({ factory, from: span.from, to: span.to, question: reviewAccessQuestion(row.agent) })}>
                Review access
              </CutPress>
            </div>
          </div>
        </div>
      </CutFrame>
    </aside>
  );
}

/** The cards of the agents that ran, one selectable at a time: a press or a key writes the agent to the address's `row`. */
function AgentGrid({
  cards,
  shown,
  marks,
  factory,
  range,
}: {
  cards: AgentRow[];
  shown: string | null;
  marks: AgentsRead['marks'];
  factory: string;
  range: StatsRange;
}) {
  const navigate = useNavigate();
  return (
    <GridList
      aria-label="Agents"
      layout="grid"
      selectionMode="single"
      disallowEmptySelection
      escapeKeyBehavior="none"
      selectedKeys={shown === null ? [] : [shown]}
      onSelectionChange={(keys) =>
        void navigate({
          to: '.',
          search: (search: Record<string, unknown>) => statsSearch({ ...search, row: keys === 'all' ? undefined : [...keys][0] }),
          resetScroll: false,
        })
      }
      className="grid grid-cols-1 gap-3 overflow-visible @lg/stats:grid-cols-2 @3xl/stats:grid-cols-3"
    >
      {cards.map((one) => (
        <AgentCard
          key={one.agent}
          row={one}
          factory={factory}
          range={range}
          edited={editedOnOf(marks, one.agent)}
          selected={one.agent === shown}
        />
      ))}
    </GridList>
  );
}

/** What the tab draws while its read is out, in the shape of what is coming. */
function AgentsReading() {
  return (
    <Reading label="Reading this factory's agents…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid grid-cols-1 gap-3 @lg/stats:grid-cols-2 @3xl/stats:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((at) => (
          <Skeleton key={at} className="h-44" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </Reading>
  );
}

/**
 * The Agents tab: a card for each agent that ran in the range, most spend first, each with its figures beside the window before and
 * whether it was edited, and the selected agent's panel beside them where the page has room and under them where it has not. The selected
 * agent is the address's `row`. Reads only its own view for the range.
 */
export function StatsAgents({ factory, range, span, row }: StatsTabProps) {
  const read = useQuery({
    ...statsViewQuery('agents', factory, span),
    placeholderData: (previous, query) => (query?.queryKey[2] === factory ? previous : undefined),
  });
  if (read.isError) return <ReadTrouble what="this factory's agents" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-agents="reading" className="@container/stats">
        <AgentsReading />
      </div>
    );
  const data = read.data;
  const named = data.agents.filter((one): one is AgentRow => one.agent !== null);
  const cards = [...named].sort((a, b) => (b.costUsd ?? 0) - (a.costUsd ?? 0));
  const unnamed = data.agents.filter((one) => one.agent === null).reduce((sum, one) => sum + one.tries, 0);
  const shown = agentShownOf(
    cards.map((one) => one.agent),
    row,
  );
  const open = cards.find((one) => one.agent === shown);
  const now = RANGE_WORDS[range].now;
  return (
    <div data-stats-agents className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="@container/stats grid min-w-0 content-start gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Label size="medium" component="h2" className="m-0 uppercase">
            Agents
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            {cards.length} {cards.length === 1 ? 'agent' : 'agents'} ran {now}
          </Body>
        </div>
        {cards.length > 0 && <AgentGrid cards={cards} shown={shown} marks={data.marks} factory={factory} range={range} />}
        <Body size="small" className="m-0 text-on-surface-variant">
          A blocked action is a tool call the agent's permissions refused.
        </Body>
        {unnamed > 0 && (
          <Body size="small" className="m-0 text-on-surface-variant">
            {unnamed} {unnamed === 1 ? 'try' : 'tries'} of steps that name no agent are not counted here.
          </Body>
        )}
        {cards.length === 0 && (
          <Body size="small" className="m-0 text-on-surface-variant">
            No agent ran {now}.
          </Body>
        )}
      </div>
      {open !== undefined && (
        <AgentPanel row={open} factory={factory} range={range} span={span} edited={editedOnOf(data.marks, open.agent)} />
      )}
    </div>
  );
}
