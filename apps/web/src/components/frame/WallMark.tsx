import { useQuery } from '@tanstack/react-query';
import { ShieldOff } from 'lucide-react';
import { WALL_NEED } from 'objects';
import { TextLink } from '@/components/look';
import { wallQuery } from '@/lib/api/wall';
import { WALL_WORDS, wallShown } from '@/lib/wall';

/** The mark's name and its hover: its word, then what it means. */
const SAID = 'Bare: sessions run with no wall';

/**
 * The standing mark in the machine bar while sessions run with no wall on a person's word: the word, a link to the wall's row on Setup,
 * where the switch takes it back. Nothing at any other word, nor before the wall is read. It cannot be dismissed, and it does not move.
 */
export function WallMark() {
  const wall = useQuery(wallQuery).data;
  if (wall === undefined || wallShown(wall.state, wall.bare !== null).word !== 'bare') return null;
  return (
    <span data-wall-mark className="flex shrink-0 items-center gap-1">
      <ShieldOff aria-hidden className="size-3.5 text-yours" />
      <TextLink to="/setup" hash={WALL_NEED} aria-label={SAID} title={SAID} className="underline">
        {WALL_WORDS.bare.text}
      </TextLink>
    </span>
  );
}
