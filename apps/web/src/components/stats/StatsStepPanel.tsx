import type { StatsSteps } from 'objects';
import type { ReactNode } from 'react';
import { useAskNemia } from '@/components/frame/HerSheet';
import { CutFrame, CutPress, Sticker } from '@/components/look';
import { Body, Headline, Label, Title } from '@/components/ui/ds';
import { durationWords } from '@/lib/duration';
import { dollars } from '@/lib/money';
import { memoryWord } from '@/lib/queued';
import { RANGE_WORDS, type StatsRange, type StatsTabProps } from '@/lib/stats';

/** A row of the steps view. */
export type StepRow = StatsSteps['steps'][number];

/** A list row: what it names, and its value to the right. */
function Item({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <li className="flex justify-between gap-3 border-t border-outline-variant py-2">
      <Body size="small" className="m-0 min-w-0 break-words">
        {name}
      </Body>
      <Body size="small" className="m-0 text-right text-on-surface-variant">
        {children}
      </Body>
    </li>
  );
}

/** A titled list of the panel. */
function Section({ title, empty, children }: { title: string; empty: string | null; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label size="small" component="h3" className="m-0 uppercase">
        {title}
      </Label>
      {empty === null ? (
        <ul className="m-0 flex list-none flex-col p-0">{children}</ul>
      ) : (
        <Body size="small" className="m-0 text-on-surface-variant">
          {empty}
        </Body>
      )}
    </div>
  );
}

/** A list of words joined as prose: `a, b and c`. */
const joined = (words: readonly string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** The step's checks: each check, then all of them. */
function Checks({ row }: { row: StepRow }) {
  const total = row.checks.passed + row.checks.refused + row.checks.unfinished;
  const several = row.workflows.length > 1;
  return (
    <Section title="Checks" empty={row.checkRows.length === 0 && total === 0 ? 'No checks' : null}>
      {row.checkRows.map((check) => (
        <Item key={`${check.workflow}/${check.check}`} name={several ? `${check.check} · ${check.workflow}` : check.check}>
          {check.medianMs === null ? '—' : durationWords(check.medianMs, 'second')} · fails {Math.round(check.refused * 100)}%
        </Item>
      ))}
      {total > 0 && (
        <Item name="all checks">
          fail {Math.round((100 * row.checks.refused) / total)}% of {total} tries
        </Item>
      )}
    </Section>
  );
}

/** The calls the step was refused most. */
function Blocked({ row, range }: { row: StepRow; range: StatsRange }) {
  return (
    <Section title="Most blocked" empty={row.denials.length === 0 ? `Nothing blocked ${RANGE_WORDS[range].now}.` : null}>
      {row.denials.map((denial) => (
        <Item key={denial.call} name={<span className="font-mono">{denial.call}</span>}>
          {denial.count} times, {denial.runs} runs
        </Item>
      ))}
    </Section>
  );
}

/** What the step's sessions held in memory, the kernel's peak and what they held in use without file cache, against what they ask for. */
function Memory({ row }: { row: StepRow }) {
  const memory = row.memory;
  const asked = memory?.askedBytes ?? null;
  return (
    <Section title="Memory" empty={memory === null ? 'No sessions' : null}>
      <Item name="Median try">{memory?.medianBytes == null ? '—' : memoryWord(memory.medianBytes)}</Item>
      <Item name="Peak">{memory?.maxBytes == null ? '—' : memoryWord(memory.maxBytes)}</Item>
      <Item name="In use, median">{memory?.inUse.medianBytes == null ? '—' : memoryWord(memory.inUse.medianBytes)}</Item>
      <Item name="In use, peak">{memory?.inUse.maxBytes == null ? '—' : memoryWord(memory.inUse.maxBytes)}</Item>
      {memory !== null && asked !== null && <Item name="Asks">{memoryWord(asked)}</Item>}
      {memory !== null && asked !== null && (
        <Item name="Over its ask">
          {memory.aboveAsked} of {memory.measured} tries
        </Item>
      )}
      {memory !== null && asked !== null && memory.inUse.measured > 0 && (
        <Item name="In use over its ask">
          {memory.inUse.aboveAsked} of {memory.inUse.measured} tries
        </Item>
      )}
    </Section>
  );
}

/** The sentence over Ask Nemia and the question it asks: what went over the step's memory, or what would make it cheaper or faster. */
function askOf(row: StepRow) {
  const memory = row.memory;
  if (memory !== null && memory.aboveAsked > 0 && memory.askedBytes !== null) {
    const said = `${memory.aboveAsked} of ${memory.measured} tries went over ${memoryWord(memory.askedBytes)}.`;
    return { said, question: `${said} What should change?` };
  }
  const question = `What would make ${row.step} cheaper or faster?`;
  return { said: question, question };
}

/**
 * The selected step beside the table: its tries and spend, its checks, what it was refused, its memory, and Ask Nemia, which opens her
 * chat on the factory and the days with a question about the step.
 */
export function StatsStepPanel({
  factory,
  row,
  range,
  span,
}: {
  factory: string;
  row: StepRow;
  range: StatsRange;
  span: StatsTabProps['span'];
}) {
  const ask = useAskNemia();
  const asking = askOf(row);
  return (
    <aside data-stats-panel="step" className="min-w-0 @container/panel">
      <CutFrame size={28}>
        <div className="flex min-w-0 flex-col gap-4 pt-4">
          <div className="flex flex-col gap-1 px-4">
            <Label size="small" component="span" className="uppercase text-on-surface-variant">
              Step
            </Label>
            <Headline size="medium" component="h2" className="m-0 break-words font-brand">
              {row.step}
            </Headline>
            <Body size="small" className="m-0 text-on-surface-variant">
              {row.agent ?? 'no agent'} · in {joined(row.workflows)}
            </Body>
          </div>
          <div className="flex flex-wrap gap-2 px-4">
            <Sticker hue="ink" label="Tries">
              {row.tries}
            </Sticker>
            <Sticker hue="ink" label="Spend">
              {dollars(row.costUsd)}
            </Sticker>
          </div>
          <div className="flex min-w-0 flex-col gap-4 px-4">
            <Checks row={row} />
            <Blocked row={row} range={range} />
            <Memory row={row} />
          </div>
          <div className="flex flex-col gap-2 bg-surface-container-high p-4">
            <Title size="small" component="h3" className="m-0">
              About this step
            </Title>
            <Body size="small" className="m-0 text-on-surface-variant">
              {asking.said}
            </Body>
            <div className="flex flex-wrap items-center gap-3">
              <CutPress onPress={() => ask({ factory, from: span.from, to: span.to, question: asking.question })}>Ask Nemia</CutPress>
            </div>
          </div>
        </div>
      </CutFrame>
    </aside>
  );
}
