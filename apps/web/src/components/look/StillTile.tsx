/**
 * `StillTile`, and the drawing every tile of a choice wears, which `RadioTile` and `CheckTile` share and the look's door does
 * not export; and how their groups lay tiles out (`DESIGN.md`, *Choices*). Every line of it is a layer inside the tile's
 * own box, and the box clips nothing, so the ticks and the focus ring stand outside it whole.
 */
import { Children, type ReactNode } from 'react';
import { Body, Title } from '@/components/ui/ds';
import { CheckIcon } from '@/components/ui/ds/icons';
import { cn } from '@/components/ui/ds/utils';
import { rungOf, type Rung } from '@/lib/rank';
import { cutRing, cutShape } from './cut';
import { Level } from './Level';
import { Pending } from './Pending';

/** How a group lays its tiles out: all side by side where there is the room, all stacked where not; or always stacked. */
export type TileLayout = 'row' | 'column';

/**
 * The classes that put a row of so many tiles side by side once each has about 14rem, and take the rail off them there. A row of any
 * other count stays stacked: one tile has no side, and five or more would each be too narrow.
 */
const SIDE_BY_SIDE: Readonly<Record<number, string>> = {
  2: '@[28rem]/tiles:grid-cols-2 @[28rem]/tiles:[--tile-rail:none]',
  3: '@[42rem]/tiles:grid-cols-3 @[42rem]/tiles:[--tile-rail:none]',
  4: '@[56rem]/tiles:grid-cols-4 @[56rem]/tiles:[--tile-rail:none]',
};

/**
 * The tiles of a group, laid out and numbered: their count is read here, so no caller counts. Tiles that only stack ask no container:
 * inside a `fieldset` Chromium can lay one out 0 tall once what stands after it changes.
 * @param props.layout Side by side where there is the room, or always stacked.
 * @param props.children The tiles.
 */
export function Tiles({ layout, children }: { layout: TileLayout; children: ReactNode }) {
  const side = layout === 'row' ? SIDE_BY_SIDE[Children.toArray(children).length] : undefined;
  const tiles = <div className={cn('grid grid-cols-1 gap-3 [counter-reset:tile]', side)}>{children}</div>;
  return side === undefined ? tiles : <div className="@container/tiles">{tiles}</div>;
}

/** What a tile's box wears: a press anywhere in it is the tile's, and it adds one to its group's count. */
export const TILE = 'group/tile relative flex min-h-12 min-w-0 text-on-surface [counter-increment:tile] data-disabled:pointer-events-none';

/** How long the chosen tile's cut is, and the room to its focus ring and the ring's width, in pixels: the kit's ring's own. */
const [CUT, GAP, RING] = [12, 2, 3];

/** The time every part of the choice moves in, once, and none of it under reduced motion. */
const MOVES = 'duration-short-4 ease-standard motion-reduce:transition-none';

/** The three corners the cut leaves, each with the sides its tick draws and the way back to its corner; `TickedFrame` draws them too. */
export const TICKS = [
  '-top-1 -left-1 border-t-[1.5px] border-l-[1.5px] [--tick-in:3px_3px]',
  '-bottom-1 -left-1 border-b-[1.5px] border-l-[1.5px] [--tick-in:3px_-3px]',
  '-right-1 -bottom-1 border-r-[1.5px] border-b-[1.5px] [--tick-in:-3px_-3px]',
];

/** What a tile says. */
export type TileWords = {
  title: ReactNode;
  /** What choosing it means, in one line. */
  description?: ReactNode;
  /** The letter a question's option is answered by, read by a screen reader; without one the tile wears its number, which is not. */
  letter?: string;
  /** A word or two after its title: whose pick it is, that it was chosen. */
  note?: string;
};

/** A tile's place on a scale of two or three levels, its choices being ranked: its level, 1 the lowest, of so many. */
export type TileRank = { level: number; of: 2 | 3 };

/** The edge of a tile at rest by the rung its rank is drawn on: as firm as the rank. A scale of a tile's has no outlined rung. */
const EDGE_AT: Record<Exclude<Rung, 'outlined'>, string> = {
  filled: 'border-outline',
  tonal: 'border-outline-variant',
  dashed: 'border-dashed border-outline',
};

/** A tile's edge at rest: its rank's (`EDGE_AT`), or a hairline where its choices have none. */
const edgeOf = (rank: TileRank | undefined) => {
  const rung = rank ? rungOf(rank.level, rank.of) : 'tonal';
  return EDGE_AT[rung === 'outlined' ? 'tonal' : rung];
};

/** The hairline along a chosen tile's cut, in the corner's own square: one pixel across, where its border has no side. */
const DIAGONAL = 'polygon(0 0, 100% 100%, calc(100% - 1.41px) 100%, 0 1.41px)';

/**
 * The tile's layers under its words: its focus ring, its ground, its state, its edge, and on the chosen one the rail and the three ticks.
 * At rest the edge is as firm as the tile's rank, where it has one. It is a border, not a clipped fill over the words' ground, which axe
 * would read as the ground.
 */
function TileFrame({ chosen, disabled, rank }: { chosen: boolean; disabled: boolean; rank?: TileRank }) {
  const shape = { clipPath: cutShape(chosen ? CUT : 0, 'top-right') };
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      <span
        className={cn(
          'absolute hidden group-data-focus-visible/tile:block',
          chosen ? '-inset-[5px] bg-ring' : 'inset-0 outline-[3px] outline-offset-2 outline-ring outline-solid',
        )}
        style={{ clipPath: chosen ? cutRing(CUT, GAP, RING, 'top-right') : undefined }}
      />
      <span
        className={cn('absolute inset-0 transition-[background-color,clip-path]', MOVES, chosen && 'bg-surface-container-high')}
        style={shape}
      />
      <span
        className={cn(
          'absolute inset-0 bg-on-surface opacity-0 transition-[opacity,clip-path]',
          MOVES,
          'group-data-hovered/tile:state-opacity-hover group-data-focus-visible/tile:state-opacity-focus group-data-pressed/tile:state-opacity-pressed',
        )}
        style={shape}
      />
      <span
        className={cn(
          'absolute inset-0 border transition-[border-color,clip-path]',
          MOVES,
          disabled ? 'border-on-surface/12' : chosen ? 'border-on-surface' : edgeOf(rank),
        )}
        data-tile-edge
        style={shape}
      />
      <span
        className={cn(
          'absolute top-0 right-0 size-3 origin-top-right transition-[scale]',
          MOVES,
          disabled ? 'bg-on-surface/12' : 'bg-on-surface',
          !chosen && 'scale-0',
        )}
        style={{ clipPath: DIAGONAL }}
      />
      <span
        data-tile-rail
        className={cn(
          'absolute inset-y-0 left-0 w-1 origin-top [display:var(--tile-rail,block)] transition-[scale]',
          MOVES,
          disabled ? 'bg-on-surface-variant' : 'bg-on-surface',
          !chosen && 'scale-y-0',
        )}
      />
      {TICKS.map((corner) => (
        <span
          key={corner}
          data-tile-tick
          className={cn(
            'absolute size-2 transition-[opacity,translate] group-data-focus-visible/tile:invisible',
            MOVES,
            corner,
            disabled ? 'border-on-surface-variant' : 'border-on-surface',
            !chosen && 'opacity-0 [translate:var(--tick-in)]',
          )}
        />
      ))}
    </span>
  );
}

/** The small mono box a tile opens with: its letter or its number, turned over to ink once chosen, a check in its place where `checks`. */
function TileIndex({ letter, chosen, disabled, checks }: { letter?: string; chosen: boolean; disabled: boolean; checks: boolean }) {
  const checked = chosen && checks;
  return (
    <Body
      size="small"
      component="span"
      aria-hidden={letter === undefined ? true : undefined}
      data-tile-index
      className={cn(
        'flex h-5 shrink-0 items-center justify-center border px-1 font-mono uppercase transition-colors',
        MOVES,
        letter === undefined ? 'min-w-[26px]' : 'min-w-[22px]',
        !chosen && 'text-on-surface-variant',
        !chosen && (disabled ? 'border-on-surface/12' : 'border-outline'),
        chosen && 'text-background',
        chosen && (disabled ? 'border-on-surface-variant bg-on-surface-variant' : 'border-on-surface bg-on-surface'),
        letter === undefined && !checked && 'before:content-[counter(tile,decimal-leading-zero)]',
      )}
    >
      {checked && <CheckIcon size={12} />}
      {letter !== undefined && <span className={checked ? 'sr-only' : undefined}>{letter}</span>}
    </Body>
  );
}

/**
 * What a tile opens with: its index, or in its place the pips of a rank of three, and nothing for a rank of two, which its edge says. The
 * pips are hidden from a screen reader, which hears the level after the title, so the tile's name still begins with it.
 */
function TileLead({ rank, ...index }: { rank?: TileRank } & Parameters<typeof TileIndex>[0]) {
  if (!rank)
    return (
      <>
        <TileIndex {...index} />{' '}
      </>
    );
  if (rank.of === 2) return null;
  return (
    <span aria-hidden="true" data-tile-rank className={cn('flex h-5 shrink-0 items-center', index.disabled && 'text-on-surface-variant')}>
      <Level level={rank.level} of={rank.of} size="medium" />
    </span>
  );
}

/**
 * A tile's drawing: its layers, then its index, its title with the note after it, and its line.
 * @param props.chosen Whether it is chosen: the one tile that wears the cut, the ticks and the rail.
 * @param props.disabled Whether it cannot be chosen: its edge at 12%, its words and index in the supporting ink.
 * @param props.checks Whether a check takes the index's place once chosen, for a choice of several.
 * @param props.pending Whether it is the choice still out, drawn with the look's wait after its title.
 * @param props.rank Its place among choices that are ranked: pips in place of its index, and an edge as firm as its rank.
 */
export function TileFace({
  title,
  description,
  letter,
  note,
  chosen = false,
  disabled = false,
  checks = false,
  pending = false,
  rank,
}: TileWords & { chosen?: boolean; disabled?: boolean; checks?: boolean; pending?: boolean; rank?: TileRank }) {
  return (
    <>
      <TileFrame chosen={chosen} disabled={disabled} rank={rank} />
      <span className={cn('relative flex min-w-0 flex-1 items-start gap-3 px-3.5', description ? 'py-2.5' : 'py-3.5')}>
        <TileLead rank={rank} letter={letter} chosen={chosen} disabled={disabled} checks={checks} />
        <span className="flex min-w-0 flex-col">
          <Title
            size="small"
            component="span"
            className={cn('inline-flex min-w-0 flex-wrap items-center gap-x-2.5', disabled ? 'text-on-surface-variant' : 'text-on-surface')}
          >
            <span className="min-w-0 break-words">
              {title}
              {rank?.of === 3 && <span className="sr-only">{`, ${rank.level} of ${rank.of}`}</span>}
            </span>
            {note !== undefined && (
              <>
                {' '}
                <Body size="small" component="span" data-tile-note colorRole="on-surface-variant" className="font-mono uppercase">
                  {note}
                </Body>
              </>
            )}
            {pending && <Pending size={16} />}
          </Title>{' '}
          {description && (
            <Body component="span" className={cn('min-w-0 break-words', disabled && 'text-on-surface-variant')}>
              {description}
            </Body>
          )}
        </span>
      </span>
    </>
  );
}

/**
 * An option read where nobody can choose it: the tile `RadioTile` draws, with no control in it, framed where it was `chosen`, a check in
 * its index's place where the choice was of several (`checks`).
 * @param tile The tile's own (`TileWords`): its title, what it means, the letter it is answered by and its note; and how it was answered.
 */
export function StillTile(tile: TileWords & { chosen?: boolean; checks?: boolean }) {
  return (
    <div className={TILE}>
      <TileFace {...tile} />
    </div>
  );
}
