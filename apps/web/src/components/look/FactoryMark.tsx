import { Badge } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { markLetters } from '@/lib/factoryMark';
import { cutShape } from './cut';

/** What each of the mark's three sizes draws: its cut, and the size of its letter for one letter and for two. */
const SIZES = {
  24: { cut: 7, one: 'text-[11px]', two: 'text-[9px]' },
  36: { cut: 10, one: 'text-[15px]', two: 'text-[12px]' },
  56: { cut: 15, one: 'text-[22px]', two: 'text-[18px]' },
} as const;

/**
 * The sign that a session is at work: a square of 6 pixels in the colour of what is alive, standing still. A square, since only a
 * sticker is rounded (DESIGN.md, *Glyphs and marks*).
 *
 * @param props.className what the caller adds, to place it
 */
export function AtWorkSign({ className }: { className?: string }) {
  return <span aria-hidden="true" data-at-work className={cn('block size-1.5 bg-alive', className)} />;
}

/**
 * A factory's mark: its initial in the brand face, in capitals, on a tile whose top right corner is cut. Open, the tile is turned over.
 * With `alive` the at-work sign sits on its top left corner, and with `waiting` its count of what waits on you hangs off its foot:
 * for a mark that stands alone, a sidebar line carries them at its end. It says nothing aloud, the factory's name beside it does.
 *
 * @param props.name the factory's name
 * @param props.among the names of the factories shown beside it, which decide whether one letter or two mark it
 * @param props.open whether the factory is open, its tile turned over
 * @param props.alive whether a session of the factory is at work
 * @param props.waiting how many things wait on you in the factory; none draws no count, and only the large mark draws it:
 *   the small one is a sidebar line's, which carries its count at its end
 * @param props.size the tile's side in pixels: 24 for a sidebar line, 36 for a factory's row on Home, 56 for the identity sheet
 */
export function FactoryMark({
  name,
  among,
  open = false,
  alive = false,
  waiting = 0,
  size = 24,
}: {
  name: string;
  among: readonly string[];
  open?: boolean;
  alive?: boolean;
  waiting?: number;
  size?: 24 | 36 | 56;
}) {
  const letters = markLetters(name, among);
  const { cut, one, two } = SIZES[size];
  return (
    <span aria-hidden="true" data-factory-mark className="relative block shrink-0" style={{ width: size, height: size }}>
      <span
        className={cn(
          'grid size-full place-items-center font-brand leading-none uppercase',
          letters.length > 1 ? two : one,
          open ? 'bg-on-surface text-background' : 'bg-surface-container-highest text-on-surface',
        )}
        style={{ clipPath: cutShape(cut, 'top-right') }}
      >
        {letters}
      </span>
      {alive && <AtWorkSign className="absolute -top-[3px] -left-[3px]" />}
      {waiting > 0 && size === 56 && (
        <span className="absolute -right-1.5 -bottom-1.5">
          <Badge value={waiting} color="primary" />
        </span>
      )}
    </span>
  );
}
