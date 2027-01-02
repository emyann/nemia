import { useContext, useRef, type ReactNode } from 'react';
import { Button as AriaButton, Link as AriaLink, type ButtonProps, type LinkProps } from 'react-aria-components';
import { filled } from 'ui/facts/meaning';
import { cn } from 'ui/ds/utils';
import { cutEdge, cutRing, cutShape } from 'ui/parts';
import { Pending } from 'ui/parts';
import { usePressOut, WORKING } from 'ui/parts';
import { routeLink } from '../nav/routeLink';
import { StandsInDeck } from './InDeck';
import { Label } from 'ui/ds';

/** How long the button's cut is along each side, in pixels. */
const CUT = 12;

/** The same in a dialog's deck, whose button is cut at the top right alone, as the dialog is. */
const DECK_CUT = 10;

/** The room between the button and its focus ring, and the ring's width, in pixels: the kit's ring's own. */
const [GAP, RING] = [2, 3];

/** What the element that is the button wears, a link or a press alike: clipped by nothing, its ring and its shape laid inside it. */
const HOLDER = 'group/cut relative inline-flex outline-none';

/** The quiet form's ground and ink: no ground, the surface's ink; its hairline is a shape of its own (`HAIRLINE`). */
const QUIET = 'text-on-surface';

/**
 * The clip that leaves the quiet form's hairline: a band one pixel wide along the inside of the button's cut shape, both cuts too, as
 * a cut frame's edge runs outside its ground (`cutEdge`).
 */
const HAIRLINE = cutEdge(CUT, 1);

/**
 * The hairline's paint, the outline's colour as an image: a ground colour under the words would be taken by the accessibility check,
 * which reads no clip, as the words' ground, where the card's shows.
 */
const HAIRLINE_PAINT = 'linear-gradient(var(--md-sys-color-outline), var(--md-sys-color-outline))';

/** The ground and the ink of the filled button in a dialog's deck: its kind's, which the dialog sets. */
const IN_DECK = 'bg-(--dialog-hue) text-(--dialog-on)';

/** Its size there: no line of it is cut, whatever its words. */
const IN_DECK_SIZE = 'min-h-10 py-2 pr-[22px] pl-[18px] text-left';

/** The button's size: as tall as its words where they wrap, else one line, smaller where it is `small`. */
const sizeOf = (wraps: boolean, small: boolean) =>
  wraps ? 'min-h-10 px-6 py-2 text-left' : `whitespace-nowrap ${small ? 'h-8 px-4' : 'h-10 px-6'}`;

/** The ground and the ink of a press that is disabled, as Material draws a disabled filled button: 12 % and 38 % of the surface's ink. */
const DISABLED = 'bg-on-surface/12 text-on-surface/38';

/**
 * How the shape answers a press: it dips to 97 %, as the kit's compact controls do, and not under reduced motion. The shape alone
 * dips; the button's own box, which takes the press, keeps its size, so a press at its edge is not lost.
 */
const DIPS =
  'motion-safe:transition-[scale] motion-safe:duration-short-2 motion-safe:ease-standard motion-safe:group-data-pressed/cut:scale-[0.97]';

/**
 * What the look's filled button draws inside the element that is the button, a link or a press alike: its focus ring, a band in the cut
 * shape around it, as wide and as far as the kit's ring and shown with the keyboard on it; then its words on a shape of its own, the
 * top-right and bottom-left corners cut, exactly the button's box, in the hue of what waits on a person, with a state layer in its ink,
 * dipping while it is pressed (`DIPS`). `quiet` draws it smaller, with no ground, in the surface's ink inside a hairline along the whole
 * cut shape, both cuts too, for a button beside what already says the wait; `beside`, for a quiet one set beside a filled one, draws it
 * at the filled one's height and shape, since two buttons side by side are one size and only fill against hairline sets them apart
 * (Material's button groups: "all buttons in a standard group should be the same size",
 * m3.material.io/components/button-groups/guidelines); `disabled` draws the shape in the disabled ground and ink, with no state layer and
 * no ring; `pending` draws the look's wait (`Pending`) before its words, which stay its name, and answers neither the pointer nor a press,
 * its state layer and its dip left out; `wraps` lets words too long for a narrow place take a second line, the shape growing with them. In
 * a dialog's deck (`CutDialog`) the filled shape is the colour of the dialog's kind, cut at its top right alone, and its words wrap.
 */
function Body({
  disabled = false,
  quiet = false,
  beside = false,
  pending = false,
  wraps = false,
  children,
}: {
  disabled?: boolean;
  quiet?: boolean;
  beside?: boolean;
  pending?: boolean;
  wraps?: boolean;
  children: ReactNode;
}) {
  const inDeck = useContext(StandsInDeck) && !quiet;
  const [cut, corners] = inDeck ? ([DECK_CUT, 'top-right'] as const) : ([CUT, 'two'] as const);
  return (
    <>
      {!disabled && (
        <span
          aria-hidden="true"
          data-cut-ring
          className="pointer-events-none absolute -inset-[5px] hidden bg-ring group-data-focus-visible/cut:block"
          style={{ clipPath: cutRing(cut, GAP, RING, corners) }}
        />
      )}
      <Label
        size="large"
        component="span"
        data-cut-shape
        className={cn(
          'relative inline-flex items-center gap-2 uppercase',
          inDeck ? IN_DECK_SIZE : sizeOf(wraps, quiet && !beside),
          disabled ? DISABLED : cn(!pending && DIPS, quiet ? QUIET : inDeck ? IN_DECK : filled.yours),
        )}
        style={{ clipPath: cutShape(cut, corners) }}
      >
        {quiet && !disabled && (
          <span
            aria-hidden="true"
            data-cut-hairline
            className="pointer-events-none absolute inset-0"
            style={{ clipPath: HAIRLINE, backgroundImage: HAIRLINE_PAINT }}
          />
        )}
        {!disabled && !pending && (
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-current opacity-0 group-hover/cut:state-opacity-hover group-data-pressed/cut:state-opacity-pressed"
          />
        )}
        {pending && <Pending size={18} className="relative" />}
        <span className="relative">{children}</span>
      </Label>
    </>
  );
}

/**
 * React Aria's link drawn as the look's filled button (`Body`), or its quiet form, at the filled one's height with `beside`; the link
 * itself is clipped by nothing.
 */
function Cut({
  className,
  quiet = false,
  beside = false,
  children,
  ...props
}: Omit<LinkProps, 'className' | 'children'> & { className?: string; quiet?: boolean; beside?: boolean; children: string }) {
  return (
    <AriaLink {...props} data-cut-button="link" data-quiet={quiet || undefined} className={cn(HOLDER, className)}>
      <Body quiet={quiet} beside={beside}>
        {children}
      </Body>
    </AriaLink>
  );
}

/**
 * The look's filled button with two cut corners, as a link to a route (`routeLink`): pressed, or Enter on it, it navigates once; with
 * `quiet`, drawn with no ground inside a hairline, and with `beside` too, at the filled one's height, for a quiet button set beside a
 * filled one.
 */
export const CutButton = routeLink(Cut);

/**
 * The look's filled button with two cut corners, as a button that is pressed: `onPress` runs on a click, on Enter and on Space, and
 * its ring is the link's own. With `isDisabled` it takes no press and no focus, and is drawn in the disabled ground and ink. With
 * `pending`, its press still out, it draws the look's wait before its words and takes no second press, by the pointer, the keyboard or its
 * form (`usePressOut`): it keeps its ground and the focus, whatever `isDisabled` says, so a caller passes `isDisabled` for its other
 * reasons alone. `quiet`, `beside` and `wraps` draw it as the link's own do (`Body`). Its children are words, or an icon alone, which the
 * press then names with `aria-label`.
 */
export function CutPress({
  className,
  children,
  isDisabled = false,
  pending = false,
  quiet = false,
  beside = false,
  wraps = false,
  ...props
}: Omit<ButtonProps, 'className' | 'children' | 'style' | 'isPending'> & {
  className?: string;
  pending?: boolean;
  quiet?: boolean;
  beside?: boolean;
  wraps?: boolean;
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const out = usePressOut(button, pending, WORKING);
  return (
    <AriaButton
      {...props}
      isDisabled={isDisabled}
      {...out}
      ref={button}
      data-cut-button="press"
      data-quiet={quiet || undefined}
      className={cn(HOLDER, pending ? 'cursor-default' : 'cursor-pointer disabled:cursor-default', className)}
    >
      <Body disabled={isDisabled && !pending} pending={pending} quiet={quiet} beside={beside} wraps={wraps}>
        {children}
      </Body>
    </AriaButton>
  );
}
