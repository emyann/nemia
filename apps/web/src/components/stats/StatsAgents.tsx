import { useNavigate } from '@tanstack/react-router';
import type { StatsAgents as AgentsRead } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutField, CutFrame, Reading, TextLink, Rereading } from '@/components/look';
import { Body, GridList, GridListItem, Headline, Label, Skeleton, Title } from '@/components/ui/ds';
import { dayWords } from '@/lib/instant';
import { dollars } from '@/lib/money';
import { statsSearch } from '@/lib/routeLoads';
import { BLOCKED_MEANS, RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useStatsView } from '@/lib/useStatsView';
import { agentShownOf, editedOnOf } from '@/lib/statsAgents';
import { AgentStats, type AgentRow } from './AgentStats';

/** A figure a try, to two places, or a dash where none was measured. */
const perTry = (figure: number | null) => (figure === null ? '—' : figure.toFixed(2));

/** One figure of a card: its label, the figure, and the same figure the window before. */
function Figure({ label, figure, before, big, hover }: { label: string; figure: string; before: string; big?: boolean; hover?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Label size="small" component="span" {...(hover === undefined ? {} : { title: hover })} className="uppercase text-on-surface-variant">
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

/**
 * A card of an agent: its name, a link to its page at the range `asked`, the steps it fills, its four figures beside the window before,
 * and when it was edited.
 */
function AgentCard({
  row,
  factory,
  range,
  asked,
  edited,
  selected,
}: {
  row: AgentRow;
  factory: string;
  range: StatsRange;
  asked: StatsRange;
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
              <TextLink
                to="/factories/$factory/agents/$agent"
                params={{ factory, agent: row.agent }}
                search={asked === 7 ? {} : { range: asked }}
              >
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
              hover={BLOCKED_MEANS}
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

/** The selected agent beside the cards: its heading, then the stats the agent's own page draws too. */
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
          <AgentStats row={row} factory={factory} range={range} span={span} edited={edited} />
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
  asked,
}: {
  cards: AgentRow[];
  shown: string | null;
  marks: AgentsRead['marks'];
  factory: string;
  range: StatsRange;
  asked: StatsRange;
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
          asked={asked}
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
    <Reading label="Reading agents…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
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
export function StatsAgents({ factory, row, ...asked }: StatsTabProps) {
  const read = useStatsView('agents', factory, asked);
  const { range, span } = read.held;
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
    <Rereading rereading={read.rereading} label="Reading agents…">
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
          {cards.length > 0 && (
            <AgentGrid cards={cards} shown={shown} marks={data.marks} factory={factory} range={range} asked={asked.range} />
          )}
          {unnamed > 0 && (
            <Body size="small" className="m-0 text-on-surface-variant">
              {unnamed} {unnamed === 1 ? 'try' : 'tries'} with no agent not shown.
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
    </Rereading>
  );
}
