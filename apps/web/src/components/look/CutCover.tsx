import type { FocusEvent } from 'react';
import { Pressable } from 'ui/ds';
import { cutShape } from 'ui/parts';

/** The data marks a caller names the press by, under its own prefix. */
type Marks = { [mark: `data-${string}`]: string | true | undefined };

/**
 * A press the size of the cut frame under it, for a frame that is one button whole: it draws nothing at rest, and its state layer keeps to
 * the frame's cut. `cut` is that cut in pixels, `label` what a reader is told it is, `pressed` whether it is held in, and `onReached` is
 * told whether the keyboard is on it, so the frame draws its own focus ring. It fills the nearest positioned box.
 */
export function CutCover({
  cut,
  label,
  pressed,
  onPress,
  onReached,
  ...marks
}: {
  cut: number;
  label: string;
  pressed: boolean;
  onPress: () => void;
  onReached: (reached: boolean) => void;
} & Marks) {
  return (
    <span className="pointer-events-none absolute inset-0" style={{ clipPath: cutShape(cut) }}>
      <Pressable
        {...marks}
        aria-label={label}
        aria-pressed={pressed}
        className="pointer-events-auto absolute inset-0 rounded-none outline-none data-focus-visible:outline-none"
        classNames={{ stateLayer: 'rounded-none' }}
        onPress={onPress}
        onFocus={({ target }: FocusEvent) => onReached(target.matches(':focus-visible'))}
        onBlur={() => onReached(false)}
      >
        {null}
      </Pressable>
    </span>
  );
}
