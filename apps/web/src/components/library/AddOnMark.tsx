import { useState } from 'react';
import type { AddOn } from 'objects';
import { Glyph, Picture } from 'ui/parts';
import { iconOf } from '@/lib/api/addOns';

/**
 * An add-on's mark, in a box of one size: its own picture, whole and in its own colours, or the look's step glyph where it names none or
 * the picture does not load. The add-on's name stands beside it, so it says nothing to a screen reader.
 * @param props.addOn The add-on.
 */
export function AddOnMark({ addOn }: { addOn: AddOn }) {
  const src = iconOf(addOn);
  const [unread, setUnread] = useState<string | null>(null);
  const drawn = src !== null && src !== unread;
  return (
    <span
      data-add-on-mark={drawn ? 'picture' : 'plain'}
      className="flex size-11 shrink-0 items-center justify-center border border-outline-variant bg-background"
    >
      {drawn ? (
        <Picture src={src} alt="" className="size-7 object-contain" onEnd={(size) => size === null && setUnread(src)} />
      ) : (
        <Glyph name="step" size={24} />
      )}
    </span>
  );
}
