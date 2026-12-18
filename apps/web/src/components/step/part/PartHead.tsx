/**
 * The head of a step's part (`headOf`, lib/stepPart.ts): who the step is given, or what a wait node waits on, its word as a cut tag, its
 * name with its tries and rounds, and, from the modal's size up, its time, its session's five facts, its spend, its one note and its one
 * action; whole, its check and its gate besides. While the run's own answer is read, it says so in place of what it has not read.
 */
import { ChevronRight, Info, ShieldAlert, TriangleAlert } from 'lucide-react';
import { Avatar, Body, Label, Meter, Tag, Title } from '@/components/ui/ds';
import { ink } from '@/lib/meaning';
import type { CardNote, CardSpend, CardTime, PartHead as Head, PartSize } from '@/lib/stepPart';
import { reasonWords } from '@/lib/waitLine';
import { cn } from '@/lib/utils';
import type { WaitLine } from '../../../../contracts/wait-line.contract.ts';
import { CutTag, MeaningTag, Reading, ReadingLines, TextLink } from '../../look';

/** The ink of the time box's figure, by its kind's meaning. */
const TIME_INK: Record<CardTime['ink'], string> = {
  alive: ink.alive,
  yours: ink.yours,
  failure: ink.failure,
  plain: 'text-on-surface',
  muted: 'text-on-surface-variant',
};

const NOTE_ICON = { info: Info, shield: ShieldAlert, fail: TriangleAlert } as const;

/** A small-caps label of the head, muted: the time box's, a fact's, the spend's. */
function Key({ children, className }: { children: string; className?: string }) {
  return (
    <Label component="span" size="small" colorRole="on-surface-variant" className={cn('uppercase', className)}>
      {children}
    </Label>
  );
}

/** The step's word as a cut tag. */
export function StateTag({ head }: { head: Head }) {
  return (
    <CutTag edge={head.tag.variant === 'outlined'}>
      {head.tag.color === 'alive' ? (
        <MeaningTag data-step-tag hue="alive" className="uppercase">
          {head.tag.word}
        </MeaningTag>
      ) : (
        <Tag data-step-tag color={head.tag.color} variant={head.tag.variant} className="uppercase">
          {head.tag.word}
        </Tag>
      )}
    </CutTag>
  );
}

/**
 * What a wait node waits on, in place of an agent: `waits on` and each condition in order, with its state's word once the step is filed
 * and, in parentheses and muted, the writer's reason code in words where it gave one.
 * @param props.waits The conditions, as the head reads them.
 */
export function WaitsOn({ waits }: { waits: readonly WaitLine[] }) {
  return (
    <Body size="medium" component="span" data-step-waits className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
      <span className="text-on-surface-variant">waits on</span>
      {waits.map((wait, i) => (
        <span
          key={wait.name}
          data-waits-on={wait.name}
          data-condition-word={wait.word ?? undefined}
          data-condition-reason={wait.reason ?? undefined}
          className="break-words"
        >
          <span className="font-mono font-medium">{wait.name}</span>
          {wait.word && <span className="text-on-surface-variant"> {wait.word}</span>}
          {wait.reason && <span className="text-on-surface-variant">{` (${reasonWords(wait.reason)})`}</span>}
          {i < waits.length - 1 && (
            <span aria-hidden="true" className="text-on-surface-variant">
              {' '}
              ·
            </span>
          )}
        </span>
      ))}
    </Body>
  );
}

/**
 * The whole message of each condition that has one, under what the wait node waits on: its name and its words, wrapping, never cut.
 * @param props.waits The conditions, as the head reads them.
 */
function WaitMessages({ waits }: { waits: readonly WaitLine[] }) {
  const said = waits.filter((wait) => wait.message !== null);
  if (said.length === 0) return null;
  return (
    <dl data-step-wait-messages className="m-0 grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5">
      {said.map((wait) => (
        <div key={wait.name} className="contents">
          <Body component="dt" size="small" className="font-mono font-medium">
            {wait.name}
          </Body>
          <Body size="small" component="dd" data-condition-message={wait.name} className="m-0 break-words [overflow-wrap:anywhere]">
            {wait.message}
          </Body>
        </div>
      ))}
    </dl>
  );
}

/**
 * The agent's avatar, name and role, and the step's word as a cut tag; `no agent`, with no avatar, where the step names none; and for a
 * wait node, which has no agent, the conditions it waits on.
 */
function Who({ head }: { head: Head }) {
  const who = head.who === 'none' ? null : head.who;
  if (head.waits !== 'none')
    return (
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <WaitsOn waits={head.waits} />
        </div>
        <StateTag head={head} />
      </div>
    );
  return (
    <div className="flex items-center gap-3">
      {who && (
        <Avatar size={40} alt={who.name} fallback={who.initial} className="shrink-0 bg-secondary-container text-on-secondary-container" />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <Title size="small" component="span" data-step-agent className="truncate">
          {who?.name ?? 'no agent'}
        </Title>
        {who?.role && (
          <Body component="span" size="small" colorRole="on-surface-variant">
            {who.role}
          </Body>
        )}
      </div>
      <StateTag head={head} />
    </div>
  );
}

/** The step's name, and its tries and rounds where they are read. */
function Name({ head }: { head: Head }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
      <Label component="span" size="large" className="truncate uppercase" title={head.step}>
        {head.step}
      </Label>
      {head.round !== 'none' && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
          {head.round}
        </Body>
      )}
    </div>
  );
}

/** The time box: what it measures, its figure in its kind's ink, and its note. */
function Time({ time }: { time: CardTime }) {
  return (
    <div data-step-time className="flex flex-wrap items-baseline gap-x-2.5 bg-surface-container-highest px-3 py-2.5">
      <Key className="w-[84px]">{time.label}</Key>
      <Body size="large" component="span" className={cn('font-mono', TIME_INK[time.ink])}>
        {time.value}
      </Body>
      <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
        {time.note}
      </Body>
    </div>
  );
}

/** Facts in a grid of a label and a value: the session's five, and whole, its check and its gate. */
function Facts({ facts }: { facts: ReadonlyArray<{ key: string; value: string }> }) {
  return (
    <dl data-step-facts className="m-0 grid grid-cols-[96px_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5">
      {facts.map((fact) => (
        <div key={fact.key} className="contents">
          <dt>
            <Key>{fact.key}</Key>
          </dt>
          <Body size="medium" component="dd" data-fact={fact.key} className="m-0 font-mono break-words">
            {fact.value}
          </Body>
        </div>
      ))}
    </dl>
  );
}

/**
 * The spend: the kit's meter, its label the head's small caps, where a spend and a budget are measured, else its words in ink; with `bar`
 * off, a measured spend is its words alone, marked as the meter's kind.
 */
export function Spend({ spend, bar = true }: { spend: CardSpend; bar?: boolean }) {
  if (spend.kind === 'meter' && !bar)
    return (
      <div data-step-spend="meter" className="flex flex-wrap items-baseline gap-x-2.5 border-t border-outline-variant pt-3">
        <Key className="w-24">{spend.label}</Key>
        <Body size="medium" component="span" colorRole="on-surface" className="font-mono">
          {spend.said}
        </Body>
      </div>
    );
  if (spend.kind === 'meter')
    return (
      <div data-step-spend="meter" className="border-t border-outline-variant pt-3">
        <Meter
          label={<Key>{spend.label}</Key>}
          value={spend.value}
          maxValue={spend.max}
          valueLabel={spend.said}
          showValue
          color="tertiary"
        />
      </div>
    );
  return (
    <div data-step-spend="words" className="flex flex-wrap items-baseline gap-x-2.5 border-t border-outline-variant pt-3">
      <Key className="w-24">{spend.label}</Key>
      <Body size="medium" component="span" colorRole="on-surface" className={'font-mono'}>
        {spend.said}
      </Body>
      <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
        {spend.note}
      </Body>
    </div>
  );
}

/** The head's note, with its icon: in the failure's ink for a refusal, muted for every other; on one line at the node's size. */
function Note({ note, line = false }: { note: CardNote; line?: boolean }) {
  const Icon = NOTE_ICON[note.icon];
  return (
    <div
      data-step-note
      title={line ? note.text : undefined}
      className={cn('flex min-w-0 items-start gap-2', note.icon === 'fail' ? ink.failure : 'text-on-surface-variant')}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <Body size="small" component="span" className={cn('', line ? 'truncate' : 'break-words')}>
        {note.text}
      </Body>
    </div>
  );
}

/** The whole head's two facts beside the session's: its check and its gate, each where the step has one. */
const wholeFacts = (head: Head) => [
  ...(head.facts === 'none' ? [] : head.facts),
  ...(head.check === 'none' ? [] : [{ key: 'Check', value: head.check }]),
  ...(head.gate === 'none' ? [] : [{ key: 'Gate', value: head.gate }]),
];

/**
 * The head at `size`: on the graph's node (S), its name and word, its tries and its note on a line; in the waiting card's modal
 * (M) and whole
 * (L), its agent, its time, its facts — whole, its check and gate too — its spend, its note and its action, a link to the step's page
 * (`action`: the whole part's where it stands off the step's page).
 */
export function PartHead({ head, size, action: asked }: { head: Head; size: PartSize; action?: boolean }) {
  const action = asked ?? false;
  if (size === 'S')
    return (
      <div data-step-head="S" data-step-kind={head.kind} className="flex min-w-0 flex-col gap-1">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <Name head={head} />
          <StateTag head={head} />
        </div>
        {head.note !== 'none' && <Note note={head.note} line />}
      </div>
    );
  const facts = size === 'L' ? wholeFacts(head) : head.facts === 'none' ? [] : head.facts;
  return (
    <div
      data-step-head={size}
      {...(size === 'M' && { 'data-step-card': true })}
      data-step-name={head.step}
      data-step-kind={head.kind}
      className="flex flex-col gap-3.5 text-on-surface"
    >
      <Who head={head} />
      {head.waits !== 'none' && <WaitMessages waits={head.waits} />}
      <Name head={head} />
      {head.time !== 'none' && <Time time={head.time} />}
      {head.facts === 'none' ? (
        <div data-step-reading>
          <Reading label="Reading the step…">
            <Body size="small" component="div" className="contents">
              <ReadingLines widths={['w-3/4', 'w-1/2']} className="gap-1" />
            </Body>
          </Reading>
        </div>
      ) : (
        <Facts facts={facts} />
      )}
      {head.spend !== 'none' && <Spend spend={head.spend} />}
      {head.note !== 'none' && <Note note={head.note} />}
      {action && (
        <TextLink
          data-step-action
          to="/runs/$runId/steps/$step"
          params={{ runId: head.action.runId, step: head.action.step }}
          className="inline-flex min-h-10 items-center gap-1 self-start uppercase"
        >
          <Label size="large" component="span">
            {head.action.words}
            <ChevronRight aria-hidden="true" className="size-4" />
          </Label>
        </TextLink>
      )}
    </div>
  );
}
