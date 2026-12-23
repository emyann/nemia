/**
 * RadioTile: a choice of one among a few, each drawn as a tile.
 *
 * A block of the MD3 kit: it is copied into your project to be edited. It is
 * yours from then on: an update of the kit does not touch it. It is the
 * kit's `RadioGroup` and `Radio`, with a tile drawn around each radio.
 *
 *   <RadioTileGroup label="Delivery day" defaultValue="tue">
 *     <RadioTile value="mon" title="Monday" description="16 November" />
 *     <RadioTile value="tue" title="Tuesday" description="17 November" />
 *   </RadioTileGroup>
 *
 * It behaves as the kit's radio group does: one tab stop, the arrow keys
 * move the choice, a label and an error message. The whole tile is pressed.
 * The selected tile takes the `primary` outline and an 8% tint; the radio
 * itself stays, so the choice does not rest on colour.
 *
 * Neither Material 3 nor React Aria describes a radio tile. The radio is
 * Material's (https://m3.material.io/components/radio-button/specs); the
 * tile borrows an outlined card's container
 * (https://m3.material.io/components/cards/specs: the medium corner, the
 * `outline-variant` outline) and its title-small and body-medium type.
 */
import { Body, Radio, RadioGroup, Title } from '@/components/ui/ds';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { Pending } from './Pending';
import { useWaitSaid, WORKING } from './pressOut';

/** How a group lays its tiles out. */
export type TileLayout = 'row' | 'column' | 'grid';

/** The classes of each layout: a grid's column is never wider than the room there is. */
export const TILE_LAYOUT: Record<TileLayout, string> = {
  row: 'flex flex-wrap gap-3',
  column: 'flex flex-col gap-3',
  grid: 'grid grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))] gap-3',
};

type RadioTileGroupProps = Omit<ComponentProps<typeof RadioGroup>, 'isReadOnly'> & {
  /** Whether a choice is still out: the group keeps its look and the focus, and takes no other. */
  pending?: boolean;
  /** Tiles side by side, wrapping (the default); one under another; or in columns of 18rem at least, as many as fit. */
  layout?: TileLayout;
};

/**
 * The group of tiles, the kit's radio group: one tab stop, the arrow keys moving the choice, laid out by `layout`, taking no other choice
 * while one is `pending`.
 */
export function RadioTileGroup({ layout = 'row', pending = false, className = '', children, ...props }: RadioTileGroupProps) {
  const tiles = useRef<HTMLDivElement>(null);
  useWaitSaid(tiles, pending, WORKING);
  return (
    <RadioGroup {...props} isReadOnly={pending} className={className}>
      <div ref={tiles} className={TILE_LAYOUT[layout]}>
        {children}
      </div>
    </RadioGroup>
  );
}

type RadioTileProps = Omit<ComponentProps<typeof Radio>, 'children'> & {
  title: ReactNode;
  description?: ReactNode;
  /** Whether this tile is the choice still out, drawn with the look's wait after its title. */
  pending?: boolean;
};

/**
 * One tile of the group: the kit's radio, its `title` and `description` beside it, the whole tile pressed. A disabled tile fades its
 * outline to Material's disabled 12% and its title to the supporting ink, so it reads apart from those that can be picked, its words
 * still read. The one a `pending` group waits for draws the look's wait after its title.
 */
export function RadioTile({ title, description, pending = false, className = '', ...props }: RadioTileProps) {
  return (
    <Radio
      {...props}
      className={`border-outline-variant data-disabled:border-on-surface/12 data-selected:border-primary data-selected:bg-primary/8 min-w-40 flex-1 items-center gap-4 border py-1 ps-4 pe-4 transition-colors ${className}`}
    >
      <span className="flex min-w-0 flex-col py-1">
        <Title
          size="small"
          component="span"
          className="inline-flex items-center gap-2 text-on-surface group-data-disabled/rd:text-on-surface-variant"
        >
          {title}
          {pending && <Pending size={16} />}
        </Title>
        {description && (
          <Body component="span" className="text-on-surface-variant">
            {description}
          </Body>
        )}
      </span>
    </Radio>
  );
}
