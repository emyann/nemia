/**
 * RadioTile: a choice of one among a few that has consequences, each a tile with its name and what choosing it means.
 *
 *   <RadioTileGroup label="Delivery day" defaultValue="tue">
 *     <RadioTile value="mon" title="Monday" description="16 November" />
 *     <RadioTile value="tue" title="Tuesday" description="17 November" />
 *   </RadioTileGroup>
 *
 * It behaves as the kit's radio group does: one tab stop, the arrow keys move the choice, a label and an error message. The whole tile
 * is pressed. The group is the kit's `RadioGroup`; the tile is React Aria's own `Radio`, since the kit's always draws its circle and a
 * tile says the choice by its index and its shape instead (`DESIGN.md`, *Choices*).
 *
 * Neither Material 3 nor React Aria describes a radio tile. The tile borrows an outlined card's container
 * (https://m3.material.io/components/cards/specs: the `outline-variant` outline) and its title-small and body-medium type.
 */
'use client';

import { useRef, type ComponentProps } from 'react';
import { Radio } from 'react-aria-components';
import { RadioGroup } from '../ds/index.ts';
import { useWaitSaid, WORKING } from './pressOut.ts';
import { TILE, TileFace, Tiles, type TileLayout, type TileRank, type TileWords } from './StillTile.tsx';

type RadioTileGroupProps = Omit<ComponentProps<typeof RadioGroup>, 'isReadOnly'> & {
  /** Whether a choice is still out: the group keeps its look and the focus, and takes no other. */
  pending?: boolean;
  /** All side by side once each tile has the room, else all stacked (`row`, the default); or always stacked. */
  layout?: TileLayout;
};

/**
 * The group of tiles, the kit's radio group: one tab stop, the arrow keys moving the choice, laid out by `layout`, taking no other choice
 * while one is `pending`.
 */
export function RadioTileGroup({ layout = 'row', pending = false, children, ...props }: RadioTileGroupProps) {
  const tiles = useRef<HTMLDivElement>(null);
  useWaitSaid(tiles, pending, WORKING);
  return (
    <RadioGroup {...props} isReadOnly={pending}>
      <div ref={tiles}>
        <Tiles layout={layout}>{children}</Tiles>
      </div>
    </RadioGroup>
  );
}

type RadioTileProps = Omit<ComponentProps<typeof Radio>, 'children' | 'className' | 'style'> &
  TileWords & {
    /** Whether this tile is the choice still out, drawn with the look's wait after its title. */
    pending?: boolean;
    /**
     * Its place among choices that are ranked (`rankOn`): three levels lead with pips, two with nothing, and its edge is as firm as its
     * rank.
     */
    rank?: TileRank;
  };

/**
 * One tile of the group, the whole of it pressed: its `title`, its `description`, and before them its number in the group or, for a
 * question's option, the `letter` it is answered by, or where the choices are ranked its `rank`. A `note` is a word after its title.
 */
export function RadioTile({ title, description, letter, note, pending, rank, ...props }: RadioTileProps) {
  return (
    <Radio {...props} className={TILE}>
      {({ isSelected, isDisabled }) => (
        <TileFace {...{ title, description, letter, note, pending, rank }} chosen={isSelected} disabled={isDisabled} />
      )}
    </Radio>
  );
}
