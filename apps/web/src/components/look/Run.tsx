import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { waitTitle } from '@/lib/blocking';
import { useNavigate } from '@tanstack/react-router';
import { Clock as ClockGlyph } from 'lucide-react';
import { Body, Cell, Label, Row, Title as TitleType, TooltipTrigger } from 'ui/ds';
import { cn } from 'ui/ds/utils';
import type { RunView } from '@/lib/api/judged';
import type { RunClock as Clock } from '@/lib/api/runs';
import { namespaceOf } from '@/lib/factories';
import { titleOf } from '@/lib/factory';
import { workflowNameOf } from '@/lib/api/workflows';
import { ink } from 'ui/facts/meaning';
import { waitersOf } from '@/lib/nowChip';
import { asksBesides, assigneeName, buttonSays, nowOf, pieceWords, presentWait, type Now } from '@/lib/runWords';
import { says, type RunLayout, type RunSays, type RunSize } from '@/lib/runSays';
import { stepAnchor } from '@/lib/asks';
import type { Awaited } from '@/lib/waitLine';
import { ENDED, NOW_WORDS, OPENS } from '@/lib/words';
import { ConditionLine } from './ConditionLine';
import { HeldTooltip } from 'ui/parts';
import { CutButton } from './CutButton';
import { cutRing } from 'ui/parts';
import { CutFrame, FRAMED_ROW, type FrameHue } from './CutFrame';
import { runRecipe, runType, type RunTone, type RunType } from './run.recipe.ts';
import { RunClock, RunCost, RunMemory } from './RunFigures';
import { HoldLine } from './RunHold';
import { AssigneeLine } from './RunAssignee';
import { Chip, Fan, Ring, RunMark, Words } from './RunMarks';
import { RunMeta } from './RunMeta';
import { Facts, NamedGraph, PanelFoot, pickWrap, RunsWaiting, type PanelRead } from './RunPanel';
import { GraphMark, type GraphWrap } from './GraphMark';
import { graphColumn, markWidthOf } from '@/lib/graphMark';
import { TextLink } from './TextLink';

/** A run as the part draws it: its view, and where the list carries them, its clock's breakdown and its present wait on a person. */
type PartRun = RunView & { readonly clock?: Clock | null; readonly waitingSince?: string | null };

/** What a host puts each node of the graph inside: a button that opens the step, or shows it in the frame's bar. */

/** The props of a run at a size. */
export type RunProps = {
  run: PartRun;
  size: RunSize;
  layout?: RunLayout;
  asOf: Date;
  among?: readonly PartRun[];
  wrap?: GraphWrap;
  read?: PanelRead | null;
  titleEnd?: ReactNode;
  action?: ReactNode;
  pick?: StepPick;
  ringed?: 'focus' | 'yours';
  still?: string;
  noteWidth?: number;
  /** At md as a row, one cell, its graph under its text; at sm, two lines, `action` at the end of the second. */
  stacked?: boolean;
  /**
   * At md as a stacked row or a card, whether its graph at S is wider than it: it is then drawn at XS, its names in its nodes' tooltips,
   * and a card names the step now by its chip, and what does not fit its line, or beside the graph, goes under it.
   */
  tight?: boolean;
  /** Whether it fills the height it is given, at sm and as a card at md: the frame as tall, the card's foot at its foot. */
  fill?: boolean;
  children?: ReactNode;
  className?: string;
};

/** The step a panel's press shows, and what a press on a node does with its step: the frame shows it in its bar. */
type StepPick = { selected: string | null; onStep: (step: string) => void };

/**
 * The band around a card, in the cut's shape, a few pixels off its edge: the focus colour while it is shown, yellow while it is to decide.
 */
const RING: Record<'focus' | 'yours', string> = { focus: 'bg-ring', yours: 'bg-yours/60' };

/** Each tone's frame: its edge in the tone's hue where it is at work, waits on you or failed; the line's ink for the rest. */
const HUE: Record<RunTone, FrameHue> = { alive: 'alive', yours: 'yours', failure: 'failure', waits: 'none', rest: 'none' };

/** The cut of each size's frame. */
const CUT = { sm: 9, md: 12, lg: 24, xl: 28 } as const;

/** What a finished run says now: its last step at rest, and how it ended. */
const endedOf = (run: PartRun) =>
  ({
    step: run.steps.at(-1)?.name ?? '',
    tone: 'rest',
    budget: null,
    words: [run.outcome ? ENDED[run.outcome].word : ENDED.succeeded.word],
    wait: null,
    cause: null,
  }) satisfies Now;

/** What the part reads once for every size: the run's step now (`nowOf`, or how it ended), its tone, its slots and its ladder. */
function readOf({ run, size, layout = 'card', stacked = false }: Pick<RunProps, 'run' | 'size' | 'layout' | 'stacked'>) {
  const now = nowOf(run) ?? endedOf(run);
  const s = runRecipe({ size, layout, stacked, tone: now.tone });
  return { now, s, type: runType(size, layout), say: says(size, layout), finished: run.state === 'finished', title: titleOf(run) };
}

/** The kit's primitive of each type role a run's parts take. */
const PRIMITIVE = { body: Body, label: Label, title: TitleType } as const;

/** Words of a run's part in the type role `type` gives it (`runType`), as a span, with the slot's class and marks. */
function Typed({ type, children, ...props }: { type: RunType; children: ReactNode } & HTMLAttributes<HTMLSpanElement>) {
  const Primitive = PRIMITIVE[type.role];
  return (
    <Primitive size={type.size} component="span" {...props}>
      {children}
    </Primitive>
  );
}

type Look = ReturnType<typeof readOf>;

/** The marks a slot carries: what of the ladder it says, look by the part's tests. */
const saying = (...things: RunSays[]) => ({ 'data-run-says': things.join(' ') });

/**
 * A run at a size, one part whatever surface draws it: each size says everything the size under it does, and more (`says`,
 * `lib/runSays.ts`), drawn by one recipe (`runRecipe`) in its tone (`ChipTone`, the run's chip's colour).
 *
 * - **xs**, a mark: the step now's diamond and the id's end, a link (`RunMark`), where a run is named inside something else.
 * - **sm**, a line: and the step now as a small chip, the title on one line and the clock; `stacked`, two lines, the title and the clock
 *   over the id, the step and `action`, the step's chip the one that gives way (`RunLines`).
 * - **md**, a row of the runs table (`layout="row"`, the kit's `Row` with its Run and Now cells, see `RunRow`) or a card: and
 *   factory / workflow, the words of its wait (a run named a mark), the step graph at S (each node inside `wrap`) which names the step
 *   now and counts its round, the step's budget ring, its cost and how many of `among` wait on it; a row its labels too, and a held run's
 *   row its hold line (`HoldLine`: why it is held and who holds it), and under it who has the run in hand (`AssigneeLine`).
 * - **lg**, a card: and its labels and Open run; a card that waits on you glows.
 * - **xl**, a panel: and each step named under the graph at M with its agent, the facts, the runs it waits on and that wait on it, and
 *   the step's last line from `read`, the run read alone.
 *
 * `asOf` is the instant its clock is said at. `pick` makes each node of the panel's graph a button that shows its step (`data-tile`,
 * pressed while it is the step shown); `ringed` draws a band in the cut's shape around a line or a card, the focus colour or yellow.
 * `titleEnd` stands after the title (the card's chevron), `action` before Open the run at lg (the waiting card's Approve, Answer or Fix
 * it): Approve and Answer say the wait's words in the line's stead (`buttonSays`), but where the step asks more (`asksBesides`) or
 * its answer is sent; beside Fix it the line keeps them, since the button says no reason. It stands Open the run
 * at its own height (`CutButton`'s `beside`), `children` under what the part says (the card's lines), and `still` is the class of every
 * control the part draws (`nodrag` on a canvas). A finished run is drawn at rest, by its last step and how it ended.
 * @param props The run, the size to draw it at, and what the surface gives it (`RunProps`).
 */
export function Run(props: RunProps) {
  const { run, size, among = [] } = props;
  if (size === 'xs') {
    const s = runRecipe({ size });
    return (
      <span data-run={run.id} {...saying('state', 'id')} className={cn(s.base(), props.className)}>
        <RunMark id={run.id} run={run} />
      </span>
    );
  }
  const look = readOf(props);
  if (size === 'sm' && props.stacked) return <RunLines {...props} look={look} />;
  if (size === 'sm') return <RunLine {...props} look={look} />;
  if (size === 'md' && props.layout === 'row') return <RunRow {...props} look={look} />;
  if (size === 'md') return <RunCard {...props} look={look} among={among} />;
  return <RunBig {...props} look={look} among={among} />;
}

/**
 * The run's title, a link to its page as wide as its words up to its room, on a card raised over the copy control's target (a
 * row's leaves it the control's); whole in the kit's tooltip only while it is cut, the tooltip beside its words; `end` at the row's
 * end however short the title; a card's heading where `heading`.
 */
function Title({ run, look, still, end, heading }: { run: PartRun; look: Look; still?: string; end?: ReactNode; heading?: boolean }) {
  const Holder = heading ? 'h3' : 'span';
  return (
    <Holder {...saying('title')} className="m-0 flex min-w-0 items-start gap-1">
      <TooltipTrigger delay={300}>
        <TextLink to="/runs/$runId" params={{ runId: run.id }} className={cn(look.s.title(), still)}>
          <Typed type={look.type.title}>{look.title}</Typed>
        </TextLink>
        <HeldTooltip repeats>{look.title}</HeldTooltip>
      </TooltipTrigger>
      {end && <span className="ml-auto inline-flex shrink-0">{end}</span>}
    </Holder>
  );
}

/**
 * The run's clock: how long it has waited on you this time, in yellow, where the list dates that wait; else its time at work. With
 * `rings`, where it is the one thing that says the wait, the ring of a run that newly waits leaves it.
 */
function ClockSaid({ run, look, asOf, rings = false }: { run: PartRun; look: Look; asOf: Date; rings?: boolean }) {
  if (look.now.tone === 'yours' && run.waitingSince) {
    const waited = presentWait({ waitingSince: run.waitingSince }, asOf);
    return (
      <Typed
        type={look.type.clock}
        data-waited
        data-wait-ring={rings ? '' : undefined}
        {...saying('clock')}
        className={cn(look.s.clock(), ink.yours)}
      >
        waited {waited}
      </Typed>
    );
  }
  return (
    <span {...saying('clock')} className="inline-flex">
      <RunClock
        run={{ ...run, clock: run.clock ?? null }}
        asOf={asOf}
        finished={look.finished}
        size={look.type.clock.size}
        className={look.s.clock()}
      />
    </span>
  );
}

/** The run's cost, in ink, at `size` (medium by default), with its tokens by kind over it; nothing where none was measured. */
function CostSaid({ run, size }: { run: PartRun; size?: 'small' | 'medium' }) {
  return (
    <span data-cost {...saying('cost')} className="inline-flex shrink-0 text-on-surface">
      <RunCost run={run} size={size} />
    </span>
  );
}

/**
 * The few words of the run's wait, on its line, cut to it on a card, with on hover the api's words for its wait or hold, else the words
 * whole, and what it waits for.
 */
function WordsSaid({ run, look, among, cut }: { run: PartRun; look: Look; among: readonly PartRun[]; cut?: boolean }) {
  const words = look.now.words;
  if (words.length === 0) return null;
  const whole = words.map(pieceWords).join(' ');
  const said = look.now.cause ?? (run.waiting?.word || run.holding?.word);
  return (
    <span data-wait-ring={look.now.tone === 'yours' ? '' : undefined} {...saying('words')} className={cn('min-w-0', cut && 'truncate')}>
      <Words
        words={words}
        tone={look.now.tone}
        among={among.filter((other) => other.id !== run.id)}
        title={cut ? [said || whole, waitTitle(run.waiting) ?? waitTitle(run.holding)].filter(Boolean).join('\n') : undefined}
        size={cut ? 'small' : 'medium'}
      />
    </span>
  );
}

/** The condition the run's step waits on, as a line of its own (`ConditionLine`); nothing where it waits on none. */
function WaitSaid({ look, still }: { look: Look; still?: string }) {
  const wait = look.now.wait;
  if (wait === null) return null;
  return (
    <span data-wait-ring={look.now.tone === 'yours' ? '' : undefined} {...saying('words')} className="block w-full min-w-0">
      <ConditionLine line={wait.line} byHand={wait.byHand} className={still} />
    </span>
  );
}

/** The band around a run's frame, cut `cut`, while it is `ringed`. */
function Band({ ringed, cut }: { ringed: 'focus' | 'yours'; cut: (typeof CUT)[keyof typeof CUT] }) {
  return (
    <span
      aria-hidden="true"
      data-ringed={ringed}
      className={cn('pointer-events-none absolute -inset-[5px]', RING[ringed])}
      style={{ clipPath: cutRing(cut, 2, 2) }}
    />
  );
}

/** A small line: the id's end, the step now as a small chip, the title on one line, and the clock. */
function RunLine({ run, asOf, still, ringed, fill = false, className, look }: RunProps & { look: Look }) {
  const { s } = look;
  return (
    <CutFrame hue="none" size={CUT.sm} fill={fill} className={cn(fill && 'h-full', className)}>
      {ringed && <Band ringed={ringed} cut={CUT.sm} />}
      <span data-run={run.id} data-now={look.now.tone} className={cn(s.base(), fill && 'grow')}>
        <Typed type={look.type.id} {...saying('id')} className={s.id()}>
          {run.id.slice(-4)}
        </Typed>
        <span {...saying('state', 'step')} className="inline-flex shrink-0">
          <Chip now={look.now} small />
        </span>
        <Title run={run} look={look} still={still} />
        <ClockSaid run={run} look={look} asOf={asOf} />
      </span>
    </CutFrame>
  );
}

/**
 * A small run on two lines, as tall as what holds it: the title and the clock, which carries the ring of a run that newly waits; then the
 * id's end, the step now, cut where the room runs out, and `action` at the end.
 */
function RunLines({ run, asOf, still, className, action, look }: RunProps & { look: Look }) {
  const { s } = look;
  return (
    <CutFrame hue="none" size={CUT.sm} className={className}>
      <div data-run={run.id} data-now={look.now.tone} data-size="sm" className={s.base()}>
        <span className={s.now()}>
          <Title run={run} look={look} still={still} />
          <span className="inline-flex shrink-0">
            <ClockSaid run={run} look={look} asOf={asOf} rings />
          </span>
        </span>
        <span className={s.foot()}>
          <Typed type={look.type.id} {...saying('id')} className={s.id()}>
            {run.id.slice(-4)}
          </Typed>
          <span {...saying('state', 'step')} className="flex min-w-0 **:min-w-0">
            <Chip now={look.now} small gives />
          </span>
          {action !== undefined && (
            <span {...saying('action')} className={s.end()}>
              {action}
            </span>
          )}
        </span>
      </div>
    </CutFrame>
  );
}

/** The room between a row's graph and its marks, in pixels. */
const MARKS_GAP = 12;

/** The sides of a cell of the kit's table, in pixels: the column's width counts them. */
const CELL_SIDES = 32;

/** About how wide a character of the small body role stands, in pixels. */
const CHAR = 7;

/**
 * About how wide a row's marks stand, in pixels: the fan and its count, or the budget's ring, which says its words once it is past its
 * cap; the wider of the two, one over the other.
 * @param run The run.
 * @param among The runs of the surface, which say how many wait on it.
 */
const marksWidthOf = (run: PartRun, among: readonly PartRun[]) => {
  const waiters = waitersOf(among, run.id).length;
  const budget = nowOf(run)?.budget;
  const fan = waiters > 0 ? 16 + CHAR * String(waiters).length : 0;
  const ring = budget ? (budget.over ? 18 + CHAR * NOW_WORDS.over(budget.capSaid).length : 14) : 0;
  return fan > ring ? fan : ring;
};

/**
 * The width of the runs table's graph column, in pixels, its cell's sides counted: the widest graph of the runs at S (`graphColumn`),
 * and beside it the room for the widest marks, so no graph is cut or scrolled, no mark is clipped and the columns stay aligned down the
 * list, the column no wider than they need.
 * @param runs The runs the table draws a row for.
 * @param among The runs of the surface, which say how many wait on each: the runs themselves by default.
 */
export function nowColumnWidth(runs: readonly PartRun[], among: readonly PartRun[] = runs) {
  const marks = runs.map((run) => marksWidthOf(run, among)).reduce((most, one) => (one > most ? one : most), 0);
  return graphColumn(runs.map((run) => markWidthOf(run, 's'))) + (marks > 0 ? MARKS_GAP + marks : 0) + CELL_SIDES;
}

/** The widest a row's note stands, in pixels (18rem). */
const NOTE_MOST = 288;

/** About how wide a character of the medium body role stands, in pixels. */
const CHAR_MEDIUM = 8;

/** How wide a run named in a note stands, in pixels: its diamond, and the last four characters of its id. */
const RUN_MARK = 20 + 4 * CHAR_MEDIUM;

/** The room a hold's or an assignee's block takes beside its words, in pixels: its padding. */
const BOX_SIDES = 16;

/** About how wide the line of a person who put a hold stands, past its words, in pixels: the actor's name and mark. */
const ACTOR = 96;

/** About how wide the words of `text` stand in the small body role, in pixels. */
const charsOf = (text: string) => text.length * CHAR;

/** The room a condition's line takes beside its words, in pixels: its tag's sides, its gaps, its link's arrow and its chevron. */
const LINE_SIDES = 76;

/** About how wide a condition's line stands, in pixels: its name, its tag and its subject; the widest where it says more. */
const conditionWidth = ({ line, byHand }: Awaited) =>
  byHand !== null || (!line.coded && line.message !== null)
    ? NOTE_MOST
    : line.name.length * CHAR_MEDIUM + charsOf(line.tag ?? '') + charsOf(line.subject ?? '') + LINE_SIDES;

/**
 * How wide the runs table's notes stand, in pixels: one width down the whole list, the widest note's, at most 18rem, so every note
 * starts at one left edge. A note is the condition the run waits on, the words of its wait, a hold's line, or who has the run in hand.
 * @param runs The runs the table draws a row for.
 */
export function noteColumnWidth(runs: readonly PartRun[]) {
  const widths = runs.map((run) => {
    const { words: parts, wait } = nowOf(run) ?? endedOf(run);
    const line = wait ? conditionWidth(wait) : 0;
    const words = parts.reduce(
      (sum, part) => sum + (typeof part === 'string' || 'part' in part ? pieceWords(part).length * CHAR_MEDIUM : RUN_MARK),
      0,
    );
    const hold = run.holding
      ? Math.max(charsOf(run.holding.why ?? NOW_WORDS.noWhy), charsOf(`${NOW_WORDS.by} ${run.holding.by ?? ''}`) + ACTOR)
      : 0;
    const back = run.assignee ? charsOf(`${NOW_WORDS.hasIt(assigneeName(run.assignee))} · ${NOW_WORDS.notTimed}`) : 0;
    return Math.max(line, words, hold + BOX_SIDES, back + BOX_SIDES);
  });
  return Math.min(
    NOTE_MOST,
    widths.reduce((most, one) => (one > most ? one : most), 0),
  );
}

/**
 * The run as a row of the runs table, two columns. Its first cell holds three lines — the title; the id, factory / workflow and labels;
 * the clock glyph with the time at work, then the cost — and beside the title, unboxed, what the run waits on (its words, or a hold's
 * note, then who has it in hand) in a sub-column of its own, so it adds no height. Where the cell is narrow (under 36rem) the note stands
 * under the title. Where the table is too narrow for its two columns (`stacked`) the row is one cell: the text, then the graph under
 * it at the text's left edge with its marks beside it. The note is `noteWidth` wide where given (`noteColumnWidth`), the same for every
 * row. Its second cell is the run's graph at S with its marks (who waits on it, the step's budget ring) beside it.
 * The row opens the run's page, as its title does, on a press or Enter, through the board's router (the kit's interactive row, with its
 * hover, pressed and focus states); a control inside it does its own thing.
 *
 * Departures from the design system: the first cell's two-part grid and its third line are hand markup, since the kit has no list row
 * with a sub-column, and the clock glyph (lucide's `Clock`, 14 px, in the ink of a meta line) is hand-placed beside kit text.
 */
function RunRow({ run, asOf, among = [], wrap, still, noteWidth, stacked = false, tight = false, look }: RunProps & { look: Look }) {
  const waiters = waitersOf(among, run.id).length;
  const navigate = useNavigate();
  const note = look.now.wait !== null || look.now.words.length > 0 || run.holding || run.assignee;
  const now = (
    <span data-now={look.now.tone} className={cn('flex items-start gap-3', stacked && 'flex-wrap')}>
      <span {...saying('graph', 'state', 'step', 'round')} className={cn(look.s.steps(), 'shrink-0')}>
        <GraphMark size={tight ? 'xs' : 's'} run={run} wrap={wrap} />
      </span>
      <span data-run-marks className="flex shrink-0 flex-col items-start gap-1.5">
        {waiters > 0 && (
          <span {...saying('waitedBy')} className="inline-flex">
            <Fan count={waiters} />
          </span>
        )}
        {look.now.budget && (
          <span {...saying('budget')} className="inline-flex">
            <Ring budget={look.now.budget} />
          </span>
        )}
      </span>
    </span>
  );
  return (
    <Row
      id={run.id}
      data-run={run.id}
      className={FRAMED_ROW}
      onAction={() => void navigate({ to: '/runs/$runId', params: { runId: run.id } })}
    >
      <Cell className="py-3 align-top">
        <span data-run-left data-now={look.now.tone} className="@container block min-w-0">
          <span className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 @xl:grid-cols-[minmax(0,1fr)_auto]">
            <span className="min-w-0 @xl:col-start-1">
              <Title run={run} look={look} still={still} />
            </span>
            {note && (
              <span
                data-run-note
                style={noteWidth === undefined ? undefined : ({ '--note': `${noteWidth}px` } as CSSProperties)}
                className="flex min-w-0 flex-col gap-1 @xl:col-start-2 @xl:row-span-3 @xl:row-start-1 @xl:w-(--note)"
              >
                <WaitSaid look={look} still={still} />
                <WordsSaid run={run} look={look} among={among} />
                {run.holding && <HoldLine holding={run.holding} />}
                {run.assignee && <AssigneeLine assignee={run.assignee} />}
              </span>
            )}
            <span {...saying('id', 'where', 'labels')} className="flex min-w-0 @xl:col-start-1">
              <RunMeta run={run} wrap />
            </span>
            <span className="flex min-w-0 items-center gap-3.5 @xl:col-start-1">
              <span data-clock className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <ClockGlyph aria-hidden="true" size={14} className="shrink-0 text-on-surface-variant" />
                <span {...saying('clock')} className="inline-flex">
                  <RunClock run={{ ...run, clock: run.clock ?? null }} asOf={asOf} finished={look.finished} />
                </span>
              </span>
              <CostSaid run={run} />
              <RunMemory run={run} />
            </span>
          </span>
        </span>
        {stacked && <div className="mt-3">{now}</div>}
      </Cell>
      {!stacked && <Cell className="py-3 align-top">{now}</Cell>}
    </Row>
  );
}

/** The run in its cut frame, in its tone: its edge, its ground, and the glow of a card at lg and up that waits on you. */
function Framed({
  run,
  look,
  size,
  ringed,
  fill = false,
  className,
  children,
}: {
  run: PartRun;
  look: Look;
  size: 'md' | 'lg' | 'xl';
  ringed?: 'focus' | 'yours';
  fill?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const tone = look.now.tone;
  return (
    <span className={cn('relative block', fill && 'h-full')}>
      {ringed && <Band ringed={ringed} cut={CUT[size]} />}
      <CutFrame
        hue={HUE[tone]}
        size={CUT[size]}
        fill={fill}
        ground={look.s.ground()}
        glow={tone === 'yours' && size !== 'md'}
        className={cn(fill && 'h-full', className)}
      >
        <article
          aria-label={look.title}
          data-run={run.id}
          data-now={tone}
          data-tone={tone}
          data-size={size}
          className={cn(look.s.base(), fill && 'grow')}
        >
          {children}
        </article>
      </CutFrame>
    </span>
  );
}

/** Where the run runs, as the card's eyebrow says it: its factory and its workflow, as a path. */
function Eyebrow({ run }: { run: PartRun }) {
  const factory = namespaceOf(run.factory);
  const workflow = workflowNameOf(run.workflowDir);
  return (
    <span data-run-where {...saying('where')} className="inline-flex min-w-0 items-center gap-1">
      <span data-factory={factory}>{factory}</span>
      <span aria-hidden="true">/</span>
      <span data-workflow={workflow}>{workflow}</span>
    </span>
  );
}

/** The run as a card at md: its eyebrow, its title on two lines, its step now and its graph over its cost. */
function RunCard({
  run,
  asOf,
  among,
  wrap,
  titleEnd,
  ringed,
  still,
  fill = false,
  tight = false,
  children,
  className,
  look,
}: RunProps & { look: Look; among: readonly PartRun[] }) {
  const { s, now } = look;
  const waiters = waitersOf(among, run.id).length;
  return (
    <Framed run={run} look={look} size="md" ringed={ringed} fill={fill} className={className}>
      <Typed type={look.type.head} className={s.head()}>
        <Eyebrow run={run} />
        <span className="inline-flex shrink-0 items-center gap-2 tracking-normal normal-case">
          {waiters > 0 && (
            <span {...saying('waitedBy')} className="inline-flex">
              <Fan count={waiters} />
            </span>
          )}
          <Typed type={look.type.id} {...saying('id')} className={s.id()}>
            {run.id.slice(-4)}
          </Typed>
        </span>
      </Typed>
      <Title run={run} look={look} still={still} end={titleEnd} heading />
      <WaitSaid look={look} still={still} />
      <span className={cn(s.now(), tight && 'flex-wrap')}>
        {tight && (
          <span className="inline-flex shrink-0">
            <Chip now={now} small />
          </span>
        )}
        <WordsSaid run={run} look={look} among={among} cut />
        <span className={cn(s.end(), 'gap-1.5')}>
          <RunMemory run={run} size="small" />
          {now.budget && (
            <span {...saying('budget')} className="inline-flex">
              <Ring budget={now.budget} />
            </span>
          )}
          <ClockSaid run={run} look={look} asOf={asOf} />
        </span>
      </span>
      <span data-foot className={cn(s.foot(), tight && 'flex-wrap', fill && 'mt-auto')}>
        <span {...saying('graph', 'state', 'step', 'round')} className={s.steps()}>
          <GraphMark size={tight ? 'xs' : 's'} run={run} wrap={wrap} className={still} />
        </span>
        <CostSaid run={run} size="small" />
      </span>
      {children}
    </Framed>
  );
}

/**
 * The run as a card at lg or a panel at xl: its meta line, its title, its step now, then its graph and its cost, and under them its action
 * and Open run on a row of their own at its right; or the panel's parts.
 */
function RunBig(props: RunProps & { look: Look; among: readonly PartRun[] }) {
  const { run, size, asOf, among, wrap, titleEnd, action, ringed, still, children, className, look } = props;
  const { s, now } = look;
  const xl = size === 'xl';
  const waiters = waitersOf(among, run.id).length;
  const worded = xl || action === undefined || now.tone === 'rest' || !buttonSays(run) || asksBesides(run) !== '';
  return (
    <Framed run={run} look={look} size={xl ? 'xl' : 'lg'} ringed={ringed} className={className}>
      <Typed type={look.type.head} {...saying('id', 'where', 'labels')} className={cn(s.head(), 'flex')}>
        <RunMeta run={run} whole={xl} />
      </Typed>
      <Title run={run} look={look} still={still} end={titleEnd} heading />
      <WaitSaid look={look} still={still} />
      <span className={s.now()}>
        {worded && <WordsSaid run={run} look={look} among={among} cut={look.now.cause !== null} />}
        <span className={s.end()}>
          {!xl && <RunMemory run={run} />}
          {!xl && waiters > 0 && (
            <span {...saying('waitedBy')} className="inline-flex">
              <Fan count={waiters} />
            </span>
          )}
          {now.budget && (
            <span {...saying('budget')} className="inline-flex">
              <Ring budget={now.budget} words={xl} />
            </span>
          )}
          {!xl && <ClockSaid run={run} look={look} asOf={asOf} rings={!worded} />}
        </span>
      </span>
      {xl ? (
        <PanelParts {...props} />
      ) : (
        <span data-foot className={s.foot()}>
          <span {...saying('graph', 'state', 'step', 'round')} className={s.steps()}>
            <GraphMark size="s" run={run} wrap={wrap} className={still} />
          </span>
          <CostSaid run={run} size="small" />
          <span {...saying('action')} className="flex basis-full flex-wrap items-center justify-end gap-2">
            {action}
            <CutButton
              to="/runs/$runId"
              params={{ runId: run.id }}
              hash={look.now.cause ? stepAnchor(look.now.step) : undefined}
              quiet
              beside={action !== undefined}
              className={still}
            >
              {OPENS}
            </CutButton>
          </span>
        </span>
      )}
      {children}
    </Framed>
  );
}

/** What the panel adds under the step now: each step named under the graph, the facts, the runs, the last line and Open run. */
function PanelParts({ run, asOf, among, wrap, pick, read = null, still, look }: RunProps & { look: Look; among: readonly PartRun[] }) {
  const waiters = waitersOf(among, run.id);
  return (
    <>
      <span {...saying('graph', 'state', 'step', 'round', 'named', 'agent')} className={look.s.steps()}>
        <NamedGraph run={run} read={read} now={asOf.getTime()} wrap={pick ? pickWrap(pick, still) : wrap} />
      </span>
      <span {...saying('facts', 'clock', 'cost', 'memory')} className="contents">
        <Facts run={run} now={nowOf(run)} asOf={asOf} clock={<ClockSaid run={run} look={look} asOf={asOf} />} className={look.s.facts()} />
      </span>
      <span {...saying('runs', 'waitedBy')} data-waiters={waiters.length} className="contents">
        <RunsWaiting run={run} among={among} className={look.s.runs()} />
      </span>
      <span {...saying('lastLine', 'action')} className="contents">
        <PanelFoot run={run} step={look.now.step} read={read} still={still} className={look.s.foot()} />
      </span>
    </>
  );
}
