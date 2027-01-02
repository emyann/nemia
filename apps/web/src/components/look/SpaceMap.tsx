/**
 * A map of space: what something holds as blocks, each as large as its weight and looking like what becomes of it (`SpaceTone`): solid for
 * what is kept, hatched for what leaves, a yellow cut outline for what is the person's. In a narrow box the same blocks are a list of bars,
 * which a wide one folds under the map, so the sizes are read without the picture. Two maps stand side by side on one scale (`spaceSides`),
 * a block of either as large as what it holds against a block of the other; under each other in a narrow box, their bars on one scale too.
 * It lays out by its own container and measures nothing: a block's words show by its own room. Nothing of it moves but the fold.
 */
import type { CSSProperties, ReactNode } from 'react';
import { Body, Focusable, Headline, Label, Title, TooltipTrigger } from 'ui/ds';
import { cn, focusRing } from 'ui/ds/utils';
import { dottedExtensionOf, nameCut } from 'ui/facts/fileForms';
import { FileName, HeldTooltip } from 'ui/parts';
import { shareOf } from '@/lib/chart';
import { spaceMap, spaceSides } from '@/lib/spaceMap';
import type { SpaceBox } from '../../../contracts/space-map.contract';
import type { SpaceSide as SpaceRoom } from '../../../contracts/space-sides.contract';
import { CutFrame } from './CutFrame';
import { Fold } from './Fold';

/** What becomes of a block: it stays, it leaves by itself, or it is the person's to decide. */
export type SpaceTone = 'kept' | 'leaves' | 'yours';

/**
 * One block: what it is called, and whether a person gave it that name, which then keeps its own case; a line of what it holds, what else
 * is to say of it, its size in words and what it weighs.
 */
type SpaceBlock = {
  readonly id: string;
  readonly name: string;
  readonly given?: boolean;
  readonly line?: string;
  readonly more?: string;
  readonly notes?: readonly string[];
  readonly size: string;
  readonly weight: number;
  readonly tone: SpaceTone;
};

/**
 * One of the one or two things a map draws: its `head`, then its blocks, `label` naming them to a screen reader, or what stands `instead`
 * where there is no map to draw.
 */
type SpaceSide = { readonly id: string; readonly head?: ReactNode } & (
  | { readonly label: string; readonly blocks: readonly SpaceBlock[] }
  | { readonly instead: ReactNode }
);

/** Each tone's word, in the legend, a block's name and its tooltip. */
const WORD: Record<SpaceTone, string> = { kept: 'Kept', leaves: 'Leaving', yours: 'Yours' };

/** The tones in the legend's order. */
const TONES = ['kept', 'leaves', 'yours'] as const satisfies readonly SpaceTone[];

/** How many times wider than tall a map that has the whole room is laid out, in hundredths. */
const RATIO = 140;

/** The board's hatching, as its charts draw it: lines of the hairline's colour, 6 pixels apart, leaning at 45 degrees. */
const HATCH: CSSProperties = {
  backgroundImage: 'repeating-linear-gradient(135deg, var(--md-sys-color-outline-variant) 0 1px, transparent 1px 6px)',
};

/** The ground of a tone that has one; what is the person's is an outline alone. */
const GROUND: Record<Exclude<SpaceTone, 'yours'>, string> = { kept: 'bg-surface-container-high', leaves: 'bg-surface-container-low' };

/** A block's place, in percent of the map. */
const placeOf = ({ left, top, right, bottom }: SpaceBox) =>
  ({
    left: `${left / 100}%`,
    top: `${top / 100}%`,
    width: `${(right - left) / 100}%`,
    height: `${(bottom - top) / 100}%`,
  }) satisfies CSSProperties;

/** The container a block is, which its words are shown by. */
const ROOM: CSSProperties = { containerType: 'size', containerName: 'room' };

/** When a block's name shows: its room is wide and tall enough for a line of it. */
const NAMED = 'hidden min-w-0 [@container_room_(min-width:56px)_and_(min-height:28px)]:flex';

/** A block's name in its room: a word of ours as a label, or a person's own in its own case, cut in its middle. */
function BlockName({ name, given = false }: { name: string; given?: boolean }) {
  if (!given)
    return (
      <span className={NAMED}>
        <Label size="medium" component="span" className="min-w-0 truncate uppercase">
          {name}
        </Label>
      </span>
    );
  const { head, tail } = nameCut(name, dottedExtensionOf(name));
  return (
    <span className={NAMED}>
      <Body size="small" component="span" className="min-w-0 truncate">
        {head}
      </Body>
      <Body size="small" component="span" className="shrink-0 whitespace-pre">
        {tail}
      </Body>
    </span>
  );
}

/** What a block shows of itself, by its room: its name, then its size, then its line. */
const BlockWords = ({ name, given, line, size }: SpaceBlock) => (
  <span className="flex h-full min-h-0 flex-col justify-between overflow-hidden px-2 py-1">
    <span className="flex min-w-0 flex-col">
      <BlockName name={name} given={given} />
      {line !== undefined && (
        <Body size="small" component="span" className="hidden truncate [@container_room_(min-width:150px)_and_(min-height:74px)]:block">
          {line}
        </Body>
      )}
    </span>
    <span className="block [@container_room_(min-width:200px)_and_(min-height:120px)]:hidden">
      <Title
        size="small"
        component="span"
        className="hidden whitespace-nowrap [@container_room_(min-width:72px)_and_(min-height:56px)]:block"
      >
        {size}
      </Title>
    </span>
    <Headline
      size="small"
      component="span"
      className="hidden whitespace-nowrap [@container_room_(min-width:200px)_and_(min-height:120px)]:block"
    >
      {size}
    </Headline>
  </span>
);

/** The lines said of a block after its name, its size and what becomes of it. */
const linesOf = ({ line, more, notes = [] }: SpaceBlock) => [line, more, ...notes].filter((part) => part !== undefined);

/** Everything a block says, for its name to a screen reader. */
const saidOf = (block: SpaceBlock) => [block.name, block.size, WORD[block.tone], ...linesOf(block)].join(', ');

/** One block of the map, which the keyboard reaches, its whole text in a tooltip. */
function Block({ block, box }: { block: SpaceBlock; box: SpaceBox }) {
  const { name, size, tone } = block;
  return (
    <li className="absolute p-px" style={placeOf(box)}>
      <TooltipTrigger delay={300}>
        <Focusable>
          <div
            role="img"
            aria-label={saidOf(block)}
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the keyboard opens a block's tooltip by focusing it
            tabIndex={0}
            data-space-block={tone}
            className={focusRing({ className: 'relative block size-full -outline-offset-2 focus-visible:z-10' })}
            style={ROOM}
          >
            {tone === 'yours' ? (
              <CutFrame hue="yours" size={9} fill glow={false} ground="bg-background" className="size-full text-yours">
                <BlockWords {...block} />
              </CutFrame>
            ) : (
              <div className={cn('size-full text-on-surface', GROUND[tone])} style={tone === 'leaves' ? HATCH : undefined}>
                <BlockWords {...block} />
              </div>
            )}
          </div>
        </Focusable>
        <HeldTooltip>
          <span className="block wrap-anywhere">{`${name} · ${size} · ${WORD[tone]}`}</span>
          {linesOf(block).map((part) => (
            <span key={part} className="block wrap-anywhere">
              {part}
            </span>
          ))}
        </HeldTooltip>
      </TooltipTrigger>
    </li>
  );
}

/** A mark in a tone's look: a bar's fill, a swatch of the legend. */
const ToneMark = ({ tone, className, style }: { tone: SpaceTone; className: string; style?: CSSProperties }) => (
  <span
    aria-hidden="true"
    className={cn('block border', tone === 'yours' ? 'border-yours' : `border-outline-variant ${GROUND[tone]}`, className)}
    style={{ ...(tone === 'leaves' ? HATCH : {}), ...style }}
  />
);

/** The blocks as a list: each its name, its size, what becomes of it, and a bar as long as it weighs against `heaviest`, of either side. */
const Bars = ({ blocks, heaviest }: { blocks: readonly SpaceBlock[]; heaviest: number }) => (
  <ul data-space-bars className="m-0 flex list-none flex-col gap-3 p-0">
    {blocks.map((block) => (
      <li key={block.id} className="flex min-w-0 flex-col gap-1">
        <span className={cn('flex min-w-0 items-baseline justify-between gap-3', block.tone === 'yours' && 'text-yours')}>
          <Title size="small" component="span" className="min-w-0">
            <FileName name={block.name} />
          </Title>
          <Body size="medium" component="span" className="shrink-0 font-mono">
            {block.size}
          </Body>
        </span>
        <ToneMark tone={block.tone} className="h-3 min-w-1" style={{ width: `${shareOf(block.weight, heaviest) / 10}%` }} />
        <Body size="small" component="span" colorRole="on-surface-variant" className="wrap-anywhere">
          {[WORD[block.tone], ...linesOf(block)].join(' · ')}
        </Body>
      </li>
    ))}
  </ul>
);

/** The whole of a side, in the steps of `spaceSides`. */
const WHOLE = 10_000;

/** The room a map has with no other map beside it. */
const ALONE: SpaceRoom = { across: WHOLE, down: WHOLE };

/** The blocks of a side that are drawn, the heaviest first: none where something stands instead. */
const drawnOf = (side: SpaceSide) =>
  'blocks' in side ? side.blocks.filter((block) => block.weight > 0).sort((a, b) => b.weight - a.weight) : [];

/** What some blocks weigh together. */
const weightOf = (blocks: readonly SpaceBlock[]) => blocks.reduce((sum, block) => sum + block.weight, 0);

/** The blocks of a side in a box as large as its `room`, at least a line tall, over their list: folded, or open under a shorter map. */
function SideMap({ blocks, room, heaviest }: { blocks: readonly SpaceBlock[]; room: SpaceRoom; heaviest: number }) {
  const boxes = spaceMap(
    blocks.map((block) => block.weight),
    (RATIO * room.across) / Math.max(1, room.down),
  );
  return (
    <div className="hidden flex-col gap-2 @xl/space:flex">
      <ul className="relative m-0 list-none p-0" style={{ height: `max(2px, calc(30rem * ${room.down / WHOLE}))` }}>
        {blocks.map((block, at) => {
          const box = boxes[at];
          return box && box.right > box.left && box.bottom > box.top ? <Block key={block.id} block={block} box={box} /> : null;
        })}
      </ul>
      {room.down === WHOLE ? (
        <Fold name="space-list" title="As a list">
          <Bars blocks={blocks} heaviest={heaviest} />
        </Fold>
      ) : (
        <Bars blocks={blocks} heaviest={heaviest} />
      )}
    </div>
  );
}

/**
 * What a side draws under its head: its map or its bars, what stands instead, or an empty ground where nothing weighs; the last two as tall
 * as the map `beside` them, where there is one.
 */
function SideBody({
  side,
  blocks,
  room,
  heaviest,
  beside,
}: {
  side: SpaceSide;
  blocks: readonly SpaceBlock[];
  room: SpaceRoom;
  heaviest: number;
  beside: boolean;
}) {
  if ('instead' in side)
    return <div className={cn('flex min-w-0 flex-col *:grow', beside ? '@xl/space:min-h-120' : 'grow')}>{side.instead}</div>;
  if (blocks.length === 0)
    return (
      <div
        data-space-map
        role="img"
        aria-label={`${side.label}: nothing`}
        className={cn('h-30 border border-outline-variant', beside && '@xl/space:h-120')}
      />
    );
  return (
    <section data-space-map aria-label={side.label} className="min-w-0">
      <SideMap blocks={blocks} room={room} heaviest={heaviest} />
      <div className="@xl/space:hidden">
        <Bars blocks={blocks} heaviest={heaviest} />
      </div>
    </section>
  );
}

/** The widths two sides take: two maps their shares, and a side with no map 14rem beside the other, or half where neither has one. */
const columnsOf = (first: number, second: number, rooms: readonly [SpaceRoom, SpaceRoom]) => {
  if (first > 0 && second > 0) return rooms.map((room) => `minmax(0,${room.across}fr)`).join(' ');
  if (first > 0) return 'minmax(0,1fr) 14rem';
  return second > 0 ? '14rem minmax(0,1fr)' : 'minmax(0,1fr) minmax(0,1fr)';
};

/** The one or two sides a map draws. */
type Sides = readonly [SpaceSide] | readonly [SpaceSide, SpaceSide];

/**
 * The map of one side, or of two on one scale: from a box 36rem wide the blocks, with their list under them, and in a narrower one the
 * lists alone, the second side under the first.
 * @param props.sides What is drawn: each side's blocks, in any order, one that weighs nothing left out, or what stands instead of them.
 */
export function SpaceMap({ sides }: { sides: Sides }) {
  const [first, second] = sides;
  const held = [drawnOf(first), second === undefined ? [] : drawnOf(second)] as const;
  const weights = [weightOf(held[0]), weightOf(held[1])] as const;
  const both = weights[0] > 0 && weights[1] > 0 ? spaceSides(...weights) : { first: ALONE, second: ALONE };
  const rooms = [both.first, both.second] as const;
  const heaviest = Math.max(1, ...held.flat().map((block) => block.weight));
  const columns = second === undefined ? 'minmax(0,1fr)' : columnsOf(...weights, rooms);
  return (
    <div className="@container/space min-w-0">
      <div
        className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-8 @xl/space:grid-cols-(--space-columns)"
        style={{ '--space-columns': columns } as CSSProperties}
      >
        {sides.map((side, at) => (
          <div key={side.id} data-space-side={side.id} className="flex min-w-0 flex-col gap-2">
            {side.head}
            <SideBody
              side={side}
              blocks={held[at] ?? []}
              room={rooms[at] ?? ALONE}
              heaviest={heaviest}
              beside={weights[1 - at] !== undefined && weights[1 - at] !== 0}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/** One line of the legend: a mark, and what it means. */
const Meaning = ({ mark, word }: { mark: ReactNode; word: string }) => (
  <li className="flex items-center gap-2">
    {mark}
    <Body size="medium" component="span" colorRole="on-surface-variant">
      {word}
    </Body>
  </li>
);

/**
 * What the looks of a block mean.
 * @param props.dashed What a dashed box stands for, where one is drawn beside the map.
 */
export const SpaceLegend = ({ dashed }: { dashed?: string }) => (
  <ul data-space-legend className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0">
    {TONES.map((tone) => (
      <Meaning key={tone} mark={<ToneMark tone={tone} className="size-3" />} word={WORD[tone]} />
    ))}
    {dashed !== undefined && (
      <Meaning mark={<span aria-hidden="true" className="block size-3 border border-dashed border-outline" />} word={dashed} />
    )}
  </ul>
);
