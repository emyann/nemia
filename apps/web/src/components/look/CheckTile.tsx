/**
 * CheckTile: several choices among a few, each drawn as a tile — the twin of `RadioTile` for a question that takes any of its options.
 *
 *   <CheckTileGroup label="Where do the answers go?" defaultValue={['retry']}>
 *     <CheckTile value="retry" title="retry" description="Into the next try." />
 *     <CheckTile value="gate" title="gate" description="With the approval." />
 *   </CheckTileGroup>
 *
 * It is the kit's `CheckboxGroup` around React Aria's own `Checkbox`, in the drawing `RadioTile` wears, but that a check takes the place
 * of a chosen tile's index, so one choice and several read apart without colour.
 *
 * Neither Material 3 nor React Aria describes a checkbox tile: it borrows an outlined card's container, as `RadioTile` does
 * (https://m3.material.io/components/cards/specs).
 */
import type { ComponentProps } from 'react';
import { Checkbox } from 'react-aria-components';
import { CheckboxGroup } from '@/components/ui/ds';
import { TILE, TileFace, Tiles, type TileLayout, type TileWords } from './StillTile';

type CheckTileGroupProps = ComponentProps<typeof CheckboxGroup> & {
  /** All side by side once each tile has the room, else all stacked (`row`, the default); or always stacked. */
  layout?: TileLayout;
};

/** The group of tiles, the kit's checkbox group: its value the list of the tiles chosen, laid out by `layout`. */
export function CheckTileGroup({ layout = 'row', children, ...props }: CheckTileGroupProps) {
  return (
    <CheckboxGroup {...props}>
      <Tiles layout={layout}>{children}</Tiles>
    </CheckboxGroup>
  );
}

type CheckTileProps = Omit<ComponentProps<typeof Checkbox>, 'children' | 'className' | 'style'> & TileWords;

/** One tile of the group, the whole of it pressed, saying what a radio tile says; a check takes its index's place once chosen. */
export function CheckTile({ title, description, letter, recommended, ...props }: CheckTileProps) {
  return (
    <Checkbox {...props} className={TILE}>
      {({ isSelected, isDisabled }) => (
        <TileFace {...{ title, description, letter, recommended }} chosen={isSelected} disabled={isDisabled} checks />
      )}
    </Checkbox>
  );
}
