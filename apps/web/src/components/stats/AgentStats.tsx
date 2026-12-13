import { useQuery } from '@tanstack/react-query';
import type { StatsAgents as AgentsRead } from 'objects';
import { useAskNemia } from '@/components/frame/HerSheet';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, CutPress, Reading, Sticker, TextLink } from '@/components/look';
import { Body, Label, Skeleton } from '@/components/ui/ds';
import { statsViewQuery } from '@/lib/api/stats';
import { dayWords } from '@/lib/instant';
import { dollars } from '@/lib/money';
import { RANGE_WORDS, reviewAccessQuestion, statsSpanOf, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { editedOnOf } from '@/lib/statsAgents';
import { useNow } from '@/lib/useNow';
import { RangeButtons } from './StatsRange';

/** One row of the view that names an agent. */
export type AgentRow = AgentsRead['agents'][number] & { agent: string };

/** `1 time`, `2 times`. */
const times = (count: number) => `${count} ${count === 1 ? 'time' : 'times'}`;

/** `1 run`, `2 runs`. */
const runs = (count: number) => `${count} ${count === 1 ? 'run' : 'runs'}`;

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

/**
 * What the Agents tab's panel and an agent's own page both draw of one agent: its tries and spend, how it was blocked against the window
 * before, the calls and commands blocked most, the skills it loaded, and Review access. Drawn as the children of a column the caller owns.
 * @param props.row The agent's row of the agents view.
 * @param props.factory The factory the stats are of.
 * @param props.range The range the row was read for.
 * @param props.span The first and last day of the range, which Review access hands to Nemia.
 * @param props.edited The day the agent was last edited in the range, or null.
 */
export function AgentStats({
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
    <>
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
    </>
  );
}

/**
 * An agent's stats under a Stats heading, on its own page: the range buttons, a link to the Stats page's Agents tab on its row, and the
 * agent's figures for the range. Reads only the agents view, kept to this agent, and keeps the figures on screen while a new range reads.
 * @param props.agent The agent's name.
 * @param props.factory The factory the stats are of.
 * @param props.range The range the address holds.
 */
export function AgentStatsSection({ agent, factory, range }: { agent: string; factory: string; range: StatsRange }) {
  const span = statsSpanOf(useNow(60_000), range);
  const read = useQuery({
    ...statsViewQuery('agents', factory, span, { agent }),
    placeholderData: (previous, query) => (query?.queryKey[2] === factory && query.queryKey[6] === agent ? previous : undefined),
  });
  const row = read.data?.agents.find((one): one is AgentRow => one.agent === agent);
  return (
    <section aria-label="Stats" data-agent-stats={agent} className="min-w-0">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Label size="medium" component="h2" className="m-0 uppercase">
              Stats
            </Label>
            <RangeButtons range={range} />
            <TextLink
              to="/factories/$factory/stats"
              params={{ factory }}
              search={{ tab: 'agents', row: agent, ...(range === 7 ? {} : { range }) }}
            >
              <Body size="small" component="span">
                See all agents
              </Body>
            </TextLink>
          </div>
          {read.isError ? (
            <ReadTrouble what="this agent's stats" error={read.error} size="small" />
          ) : read.data === undefined ? (
            <Reading label="Reading this agent's stats…" className="flex flex-col gap-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-32" />
            </Reading>
          ) : row === undefined ? (
            <Body size="small" className="m-0 text-on-surface-variant">
              No try ran {RANGE_WORDS[range].now}.
            </Body>
          ) : (
            <AgentStats row={row} factory={factory} range={range} span={span} edited={editedOnOf(read.data.marks, agent)} />
          )}
        </div>
      </CutFrame>
    </section>
  );
}
