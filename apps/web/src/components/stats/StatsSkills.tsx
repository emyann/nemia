import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { StatsSkills as SkillsRead } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, CutTag, Reading, RuleBar, TextLink, Rereading } from '@/components/look';
import { Body, Cell, Column, Label, Title, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { factorySkillsQuery } from '@/lib/api/skills';
import { definitionLink } from '@/lib/factoryAddress';
import { dayWords } from '@/lib/instant';
import { statsSearch } from '@/lib/routeLoads';
import { loadPercentOf } from '@/lib/skillLoad';
import { RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useStatsView } from '@/lib/useStatsView';
import { SkillStats, type SkillRow } from './SkillStats';

/** A figure with its unit under it, in the mono the table's numbers are drawn in. */
function Figure({ value, unit }: { value: number | null; unit: string }) {
  return (
    <span className="flex flex-col font-mono">
      <Body size="medium" component="span">
        {value ?? '—'}
      </Body>
      <Body size="small" component="span" className="text-on-surface-variant">
        {unit}
      </Body>
    </span>
  );
}

/** A skill's name as a link to its page where the factory's skill list says where it is read from, plain text where it does not. */
function SkillName({ factory, skill, from, range }: { factory: string; skill: string; from: string | undefined; range: StatsRange }) {
  if (from === undefined) return <span>{skill}</span>;
  const link = definitionLink('skill', from, skill, { factory });
  const kept = range === 7 || link.to !== '/factories/$factory/skills/$skill' ? link : { ...link, search: { ...link.search, range } };
  return <TextLink {...kept}>{skill}</TextLink>;
}

/** One skill's row of the table: its name and steps, its counts, its load rate against the window before and that rate. */
function SkillTableRow({ row, factory, from, range }: { row: SkillRow; factory: string; from: string | undefined; range: StatsRange }) {
  const percent = loadPercentOf({ offered: row.offered, loaded: row.loaded });
  const was = row.before === null ? null : loadPercentOf(row.before);
  return (
    <Row id={row.skill} data-stats-skill={row.skill}>
      <Cell>
        <span className="flex flex-col whitespace-nowrap py-2">
          <Body size="large" component="span" className="font-medium">
            <SkillName factory={factory} skill={row.skill} from={from} range={range} />
          </Body>
          <Body size="small" component="span" className="text-on-surface-variant">
            {row.steps.join(', ')}
          </Body>
        </span>
      </Cell>
      <Cell align="end">
        <Figure value={row.offered} unit="tries" />
      </Cell>
      <Cell align="end">
        <Figure value={row.loaded} unit="tries" />
      </Cell>
      <Cell>
        <span className="flex min-w-40 items-center gap-3">
          <span className="flex min-w-0 flex-1 items-center">
            <RuleBar value={percent ?? 0} axis={100} tick={was ?? undefined} />
          </span>
          <Body size="medium" component="span" className="w-12 shrink-0 text-end font-mono">
            {percent === null ? '—' : `${percent}%`}
          </Body>
        </span>
      </Cell>
      <Cell align="end">
        <Body size="medium" component="span" className="font-mono text-on-surface-variant">
          {was === null ? '—' : `${was}%`}
        </Body>
      </Cell>
    </Row>
  );
}

/** The rows of the table: the skills that were loaded, each selectable, the name a link to its page at the range `asked`. */
function SkillsTable({
  rows,
  selected,
  factory,
  range,
  asked,
  froms,
}: {
  rows: readonly SkillRow[];
  selected: string;
  factory: string;
  range: StatsRange;
  asked: StatsRange;
  froms: Map<string, string>;
}) {
  const navigate = useNavigate();
  const before = RANGE_WORDS[range].before;
  return (
    <CutFrame size={16}>
      <div data-skills-scroll className="overflow-x-auto">
        <Table
          aria-label="Skills loaded"
          className="min-w-[40rem]"
          showLastRowDivider={false}
          selectionMode="single"
          selectionBehavior="replace"
          disallowEmptySelection
          selectedKeys={[selected]}
          onSelectionChange={(keys) => {
            const [key] = keys === 'all' ? [] : keys;
            void navigate({
              to: '.',
              search: (search: Record<string, unknown>) => statsSearch({ ...search, row: key }),
              resetScroll: false,
            });
          }}
        >
          <TableHeader>
            <Column isRowHeader>Skill</Column>
            <Column align="end">Offered</Column>
            <Column align="end">Loaded</Column>
            <Column>Load rate</Column>
            <Column align="end">{before.charAt(0).toUpperCase() + before.slice(1)}</Column>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <SkillTableRow key={row.skill} row={row} factory={factory} from={froms.get(row.skill)} range={asked} />
            ))}
          </TableBody>
        </Table>
      </div>
    </CutFrame>
  );
}

/** The skills offered and never loaded, as tags, with what their descriptions cost and which were loaded in the window before. */
function NeverLoaded({ rows, range }: { rows: readonly SkillRow[]; range: StatsRange }) {
  const offers = rows.flatMap((row) => (row.offered === null ? [] : [row.offered]));
  const least = Math.min(...offers);
  const most = Math.max(...offers);
  const listed = rows.reduce((sum, row) => sum + (row.listed ?? 0), 0);
  const was = rows.filter((row) => (row.before?.loaded ?? 0) > 0);
  return (
    <CutFrame size={16}>
      <div data-never-loaded className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <Label size="medium" component="h2" className="m-0 uppercase">
            Never loaded {RANGE_WORDS[range].now}
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            {rows.length} skills
            {offers.length === 0 ? '' : least === most ? ` · offered ${least} times each` : ` · offered ${least} to ${most} times each`}
          </Body>
        </div>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {rows.map((row) => (
            <li key={row.skill}>
              <CutTag edge>
                <Body size="small" component="span" className="px-3 py-1 font-mono">
                  {row.skill}
                </Body>
              </CutTag>
            </li>
          ))}
        </ul>
        {listed > 0 && (
          <Body size="small" className="m-0 text-on-surface-variant">
            Their descriptions cost {listed} tokens a step.
            {was.length > 0 &&
              ` ${was.map((row) => `${row.skill} was loaded ${row.before?.loaded} times ${RANGE_WORDS[range].before}`).join(', ')}.`}
          </Body>
        )}
      </div>
    </CutFrame>
  );
}

/**
 * The rule lines of the skills, those that broke a rule first, a skill whose rules were all kept (two or more) on one line.
 * @param rows The skills, in the order the view answers them.
 */
function ruleLinesOf(rows: readonly SkillRow[]) {
  const broke = (row: SkillRow) => row.rules.some((rule) => rule.broken > 0);
  const ordered = [...rows.filter(broke), ...rows.filter((row) => !broke(row))];
  return ordered.flatMap((row) => {
    if (row.rules.length >= 2 && !broke(row)) {
      const tries = Math.max(...row.rules.map((rule) => rule.kept));
      return [{ key: row.skill, says: `All ${row.rules.length} rules`, skill: row.skill, verdict: `kept, ${tries} tries` }];
    }
    return row.rules.map((rule) => ({
      key: `${row.skill}/${rule.rule}`,
      says: rule.says,
      skill: row.skill,
      verdict: rule.broken > 0 ? `${rule.broken} broken of ${rule.kept + rule.broken}` : 'kept',
    }));
  });
}

/** The rules each skill states, kept or broken. */
function Rules({ rows }: { rows: readonly SkillRow[] }) {
  const lines = ruleLinesOf(rows);
  return (
    <CutFrame size={16}>
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <div className="flex flex-col gap-1">
          <Label size="medium" component="h2" className="m-0 uppercase">
            Rules
          </Label>
          <Body size="small" className="m-0 text-on-surface-variant">
            kept or broken, each try
          </Body>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          {lines.map((line) => (
            <li key={line.key} data-skill-rule className="flex flex-wrap justify-between gap-x-3 border-t border-outline-variant py-2">
              <Body size="small" component="span" className="min-w-0 break-words">
                {line.says} · {line.skill}
              </Body>
              <Body size="small" component="span" className="font-mono text-on-surface-variant">
                {line.verdict}
              </Body>
            </li>
          ))}
        </ul>
      </div>
    </CutFrame>
  );
}

/** The selected skill: its heading, then the stats the skill's own page draws too. */
function SkillPanel({
  factory,
  row,
  marks,
  range,
  span,
}: {
  factory: string;
  row: SkillRow;
  marks: SkillsRead['marks'];
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const edited = marks
    .filter((mark) => mark.kind === 'skill' && mark.name === row.skill)
    .map((mark) => mark.day)
    .sort()
    .at(-1);
  return (
    <aside data-stats-skill-panel className="min-w-0">
      <CutFrame size={28}>
        <div className="flex flex-col gap-5 p-5">
          <div className="flex min-w-0 flex-col gap-1">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              Skill
            </Label>
            <Title size="medium" component="h2" className="m-0 break-words font-brand">
              {row.skill}
            </Title>
            <Body size="small" className="m-0 text-on-surface-variant">
              offered in {row.steps.join(', ')}
              {edited === undefined ? '' : ` · edited ${dayWords(edited)}`}
            </Body>
          </div>
          <SkillStats row={row} factory={factory} range={range} span={span} />
        </div>
      </CutFrame>
    </aside>
  );
}

/** What the tab draws while its read is out, in the shape of what is coming. */
function SkillsReading() {
  return (
    <Reading label="Reading skills…" className="grid gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid min-w-0 gap-6">
        <Skeleton className="h-96" />
        <Skeleton className="h-40" />
      </div>
      <Skeleton className="h-96" />
    </Reading>
  );
}

/**
 * The Skills tab: a table of the skills that were loaded, each with its load rate against the window before, the skills never loaded and
 * the rules a skill states under it, and the selected skill beside it where the page has room and under it where it has not. The selected
 * skill is the address's `row`, the first row without one. Reads only its own view for the range.
 */
export function StatsSkills({ factory, row, ...asked }: StatsTabProps) {
  const read = useStatsView('skills', factory, asked);
  const { range, span } = read.held;
  const places = useQuery(factorySkillsQuery(factory)).data;
  if (read.isError) return <ReadTrouble what="this factory's skill stats" error={read.error} />;
  if (read.data === undefined)
    return (
      <div data-stats-skills="reading">
        <SkillsReading />
      </div>
    );
  const rows = read.data.skills;
  const froms = new Map([...(places ?? [])].reverse().flatMap((place) => place.skills.map((skill) => [skill.name, place.from] as const)));
  const loaded = rows.filter((one) => one.loaded > 0);
  const never = rows.filter((one) => one.loaded === 0);
  const selected = loaded.find((one) => one.skill === row) ?? loaded[0];
  if (rows.length === 0)
    return (
      <Rereading rereading={read.rereading} label="Reading skills…">
        <Body data-stats-skills size="small" className="m-0 text-on-surface-variant">
          No skills {RANGE_WORDS[range].now}.
        </Body>
      </Rereading>
    );
  return (
    <Rereading rereading={read.rereading} label="Reading skills…">
      <div data-stats-skills className="grid grid-cols-[minmax(0,1fr)] gap-6 @5xl/page:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="@container/skills grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <Label size="medium" component="h2" className="m-0 uppercase">
                Skills
              </Label>
              <Body size="small" className="m-0 text-on-surface-variant">
                {rows.length} offered · tick: {RANGE_WORDS[range].before}
              </Body>
            </div>
            {selected === undefined ? (
              <Body size="small" className="m-0 text-on-surface-variant">
                None loaded {RANGE_WORDS[range].now}.
              </Body>
            ) : (
              <SkillsTable rows={loaded} selected={selected.skill} factory={factory} range={range} asked={asked.range} froms={froms} />
            )}
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 @3xl/skills:grid-cols-2">
            {never.length > 0 && <NeverLoaded rows={never} range={range} />}
            {rows.some((one) => one.rules.length > 0) && <Rules rows={rows} />}
          </div>
        </div>
        {selected !== undefined && <SkillPanel factory={factory} row={selected} marks={read.data.marks} range={range} span={span} />}
      </div>
    </Rereading>
  );
}
