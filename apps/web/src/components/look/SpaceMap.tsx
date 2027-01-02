/**
 * A map of space: what something holds as blocks, each as large as its weight and looking like what becomes of it (`SpaceTone`): solid for
 * what is kept, hatched for what leaves, a yellow cut outline for what is the person's. In a narrow box the same blocks are a list of bars,
 * which a wide one folds under the map, so the sizes are read without the picture. It lays out by its own container and measures nothing:
 * a block's words show by its own room. Nothing of it moves but the fold.
 */
import type { CSSProperties } from 'react';
import { Body, Focusable, Headline, Label, Title, TooltipTrigger } from 'ui/ds';
import { cn, focusRing } from 'ui/ds/utils';
import { dottedExtensionOf, nameCut } from 'ui/facts/fileForms';
import { FileName, HeldTooltip } from 'ui/parts';
import { shareOf } from '@/lib/chart';
import { spaceMap } from '@/lib/spaceMap';
import type { SpaceBox } from '../../../contracts/space-map.contract';
import { CutFrame } from './CutFrame';
import { Fold } from './Fold';

/** What becomes of a block: it stays, it leaves by itself, or it is the person's to decide. */
export type SpaceTone = 'kept' | 'leaves' | 'yours';

/** One block: what it is called, a line of what it holds, what else is to say of it, its size in words and what it weighs. */
type SpaceBlock = {
  readonly id: string;
  readonly name: string;
  readonly line?: string;
  readonly more?: string;
  readonly size: string;
  readonly weight: number;
  readonly tone: SpaceTone;
};

/** Each tone's word, in the legend, a block's name and its tooltip. */
const WORD: Record<SpaceTone, string> = { kept: 'Kept', leaves: 'Leaving', yours: 'Yours' };

/** The tones in the legend's order. */
const TONES = ['kept', 'leaves', 'yours'] as const satisfies readonly SpaceTone[];

/** How many times wider than tall the map is laid out, in hundredths. */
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

/** The longest name cut at its end, where a longer one is cut in its middle. */
const PLAIN = 20;

/** A block's name in its room: whole, or cut, a long one in its middle. */
function BlockName({ name }: { name: string }) {
  const { head, tail } = name.length > PLAIN ? nameCut(name, dottedExtensionOf(name)) : { head: name, tail: '' };
  return (
    <span className="hidden min-w-0 [@container_room_(min-width:56px)_and_(min-height:28px)]:flex">
      <Label size="medium" component="span" className={cn('min-w-0 truncate', name.length <= PLAIN && 'uppercase')}>
        {head}
      </Label>
      <Label size="medium" component="span" className="shrink-0 whitespace-pre">
        {tail}
      </Label>
    </span>
  );
}

/** What a block shows of itself, by its room: its name, then its size, then its line. */
const BlockWords = ({ name, line, size }: SpaceBlock) => (
  <span className="flex h-full min-h-0 flex-col justify-between overflow-hidden px-2 py-1">
    <span className="flex min-w-0 flex-col">
      <BlockName name={name} />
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

/** Everything a block says, for its name to a screen reader. */
const saidOf = ({ name, size, tone, line, more }: SpaceBlock) =>
  [name, size, WORD[tone], line, more].filter((part) => part !== undefined).join(', ');

/** One block of the map, which the keyboard reaches, its whole text in a tooltip. */
function Block({ block, box }: { block: SpaceBlock; box: SpaceBox }) {
  const { name, line, more, size, tone } = block;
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
          {[line, more].map(
            (part) =>
              part !== undefined && (
                <span key={part} className="block wrap-anywhere">
                  {part}
                </span>
              ),
          )}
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

/** The blocks as a list: each its name, its size, what becomes of it, and a bar as long as it is heavy beside the heaviest. */
const Bars = ({ blocks }: { blocks: readonly SpaceBlock[] }) => (
  <ul data-space-bars className="m-0 flex list-none flex-col gap-3 p-0">
    {blocks.map(({ id, name, line, more, size, weight, tone }) => (
      <li key={id} className="flex min-w-0 flex-col gap-1">
        <span className={cn('flex min-w-0 items-baseline justify-between gap-3', tone === 'yours' && 'text-yours')}>
          <Title size="small" component="span" className="min-w-0">
            <FileName name={name} />
          </Title>
          <Body size="medium" component="span" className="shrink-0 font-mono">
            {size}
          </Body>
        </span>
        <ToneMark tone={tone} className="h-3 min-w-1" style={{ width: `${shareOf(weight, blocks[0]?.weight ?? 1) / 10}%` }} />
        <Body size="small" component="span" colorRole="on-surface-variant" className="wrap-anywhere">
          {[WORD[tone], line, more].filter((part) => part !== undefined).join(' · ')}
        </Body>
      </li>
    ))}
  </ul>
);

/**
 * The map of `blocks`: from a box 36rem wide the blocks, with their list folded under them, and in a narrower one the list alone.
 * @param props.label What the map is of, to a screen reader.
 * @param props.blocks The blocks, in any order; one that weighs nothing is left out.
 */
export function SpaceMap({ label, blocks }: { label: string; blocks: readonly SpaceBlock[] }) {
  const drawn = blocks.filter((block) => block.weight > 0).sort((a, b) => b.weight - a.weight);
  const boxes = spaceMap(
    drawn.map((block) => block.weight),
    RATIO,
  );
  if (drawn.length === 0)
    return <div data-space-map role="img" aria-label={`${label}: nothing`} className="h-30 border border-outline-variant" />;
  return (
    <section data-space-map aria-label={label} className="@container/space min-w-0">
      <div className="hidden flex-col gap-2 @xl/space:flex">
        <ul className="relative m-0 h-120 list-none p-0">
          {drawn.map((block, at) => {
            const box = boxes[at];
            return box && box.right > box.left && box.bottom > box.top ? <Block key={block.id} block={block} box={box} /> : null;
          })}
        </ul>
        <Fold name="space-list" title="As a list">
          <Bars blocks={drawn} />
        </Fold>
      </div>
      <div className="@xl/space:hidden">
        <Bars blocks={drawn} />
      </div>
    </section>
  );
}

/** What the three looks of a block mean. */
export const SpaceLegend = () => (
  <ul data-space-legend className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0">
    {TONES.map((tone) => (
      <li key={tone} className="flex items-center gap-2">
        <ToneMark tone={tone} className="size-3" />
        <Body size="medium" component="span" colorRole="on-surface-variant">
          {WORD[tone]}
        </Body>
      </li>
    ))}
  </ul>
);
