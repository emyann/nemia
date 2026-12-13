import { useQuery } from '@tanstack/react-query';
import type { StatsSkills as SkillsRead } from 'objects';
import { useAskNemia } from '@/components/frame/HerSheet';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { CutFrame, CutPress, Reading, Sticker, TextLink } from '@/components/look';
import { Body, Label, Skeleton } from '@/components/ui/ds';
import { statsViewQuery } from '@/lib/api/stats';
import { loadChangeOf, loadPercentOf } from '@/lib/skillLoad';
import { RANGE_WORDS, statsSpanOf, type StatsRange, type StatsTabProps } from '@/lib/stats';
import { useNow } from '@/lib/useNow';
import { RangeButtons } from './StatsRange';

/** A skill's row of the view. */
export type SkillRow = SkillsRead['skills'][number];

/** One of the numbers of a skill: its name and what it counts. */
function Fact({ name, value }: { name: string; value: string }) {
  return (
    <li className="flex flex-wrap justify-between gap-x-3 border-t border-outline-variant py-2">
      <Body size="small" component="span" className="text-on-surface-variant">
        {name}
      </Body>
      <Body size="small" component="span" className="font-mono">
        {value}
      </Body>
    </li>
  );
}

/** What the selected skill's panel asks Nemia, and its button, which opens her chat on the factory and the days. */
function AskSkill({ factory, skill, span }: { factory: string; skill: string; span: StatsTabProps['span'] }) {
  const ask = useAskNemia();
  const question = `Why do tries skip ${skill}, and should its description say when to load it?`;
  return (
    <div className="flex flex-col gap-2 bg-surface-container-high p-4">
      <Body size="small" className="m-0 text-on-surface-variant">
        {question}
      </Body>
      <div className="flex flex-wrap items-center gap-3">
        <CutPress onPress={() => ask({ factory, from: span.from, to: span.to, question })}>Ask Nemia</CutPress>
      </div>
    </div>
  );
}

/**
 * What the Skills tab's panel and a skill's own page both draw of one skill: how often it was loaded and its load rate, the change
 * against the window before in words, its numbers, and Ask Nemia. Drawn as the children of a column the caller owns.
 * @param props.row The skill's row of the skills view.
 * @param props.factory The factory the stats are of.
 * @param props.range The range the row was read for.
 * @param props.span The first and last day of the range, which Ask Nemia hands to Nemia.
 */
export function SkillStats({
  row,
  factory,
  range,
  span,
}: {
  row: SkillRow;
  factory: string;
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const before = RANGE_WORDS[range].before;
  const percent = loadPercentOf({ offered: row.offered, loaded: row.loaded });
  const change = loadChangeOf({ offered: row.offered, loaded: row.loaded }, row.before);
  const step = row.steps.length === 1 ? ` ${row.steps[0]}` : '';
  const sentence = row.offered === null ? `Loaded in ${row.loaded} tries` : `Loaded in ${row.loaded} of ${row.offered}${step} tries`;
  const changed =
    change.kind === 'none' ? '' : change.kind === 'same' ? `, the same as ${before}` : `, ${change.kind} from ${change.from}% ${before}`;
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <Sticker hue="ink" label="Loaded">
          {row.loaded}
        </Sticker>
        <Sticker hue="ink" label="Load rate">
          {percent === null ? '—' : `${percent}%`}
        </Sticker>
      </div>
      <Body size="medium" className="m-0">
        {sentence}
        {changed}.{row.rules.length > 0 && " A try that skips it misses the skill's rules."}
      </Body>
      <div className="flex flex-col gap-1">
        <Label size="small" component="h3" className="m-0 uppercase">
          In numbers
        </Label>
        <ul className="m-0 flex list-none flex-col p-0">
          <Fact name="offered" value={row.offered === null ? '—' : `${row.offered} tries`} />
          <Fact name="loaded" value={`${row.loaded} tries`} />
          {row.loads !== row.loaded && <Fact name="times loaded" value={String(row.loads)} />}
          {row.before !== null && row.before.offered !== null && row.before.offered > 0 && (
            <Fact name={before} value={`${row.before.loaded} of ${row.before.offered}, ${loadPercentOf(row.before)}%`} />
          )}
          {row.listed !== null && <Fact name="in the skill list" value={`${row.listed} tokens`} />}
          {row.perTurn !== null && <Fact name="each turn" value={`${row.perTurn} tokens`} />}
        </ul>
      </div>
      <AskSkill factory={factory} skill={row.skill} span={span} />
    </>
  );
}

/**
 * A skill's stats under a Stats heading, on its own page: the range buttons, a link to the Stats page's Skills tab on its row where it
 * was loaded, and its figures for the range. Reads the factory's skills view, as the Skills tab does, and picks its row.
 * @param props.skill The skill's name.
 * @param props.factory The factory the stats are of.
 * @param props.range The range the address holds.
 */
export function SkillStatsSection({ skill, factory, range }: { skill: string; factory: string; range: StatsRange }) {
  const span = statsSpanOf(useNow(60_000), range);
  const read = useQuery({
    ...statsViewQuery('skills', factory, span),
    placeholderData: (previous, query) => (query?.queryKey[2] === factory ? previous : undefined),
  });
  const row = read.data?.skills.find((one) => one.skill === skill);
  return (
    <section aria-label="Stats" data-skill-stats={skill} className="min-w-0">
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
              search={{ tab: 'skills', ...(row !== undefined && row.loaded > 0 ? { row: skill } : {}), ...(range === 7 ? {} : { range }) }}
            >
              <Body size="small" component="span">
                See all skills
              </Body>
            </TextLink>
          </div>
          {read.isError ? (
            <ReadTrouble what="this skill's stats" error={read.error} size="small" />
          ) : read.data === undefined ? (
            <Reading label="Reading this skill's stats…" className="flex flex-col gap-3">
              <Skeleton className="h-16" />
              <Skeleton className="h-32" />
            </Reading>
          ) : row === undefined ? (
            <Body size="small" className="m-0 text-on-surface-variant">
              Not offered to this factory's steps {RANGE_WORDS[range].now}.
            </Body>
          ) : (
            <SkillStats row={row} factory={factory} range={range} span={span} />
          )}
        </div>
      </CutFrame>
    </section>
  );
}
