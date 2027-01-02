import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { GrowSurface, type GrowSurfacePlacement, GrowTrigger } from 'ui/ds';
import { GrowSurfaceRecipeContext } from 'ui/ds/components/GrowSurface';
import type { GlyphName } from 'ui/parts';
import { cn } from '@/lib/utils';
import { Deck, HUES, useSecondBeat } from './CutDialog';
import { DeckGiven } from './InDeck';
import { cutGrowRecipe, GROWN_SCREEN } from './dialog.recipe.ts';

/** How wide it is drawn, never past the window less 16 pixels on each side. */
const WIDTHS = {
  384: 'w-[min(384px,calc(100vw-2rem))]',
  460: 'w-[min(460px,calc(100vw-2rem))]',
} as const;

/** What a dialog is told of an answer no field holds: nothing here, since a press outside never closes what grew. */
const untold = () => undefined;

/** What the open surface holds: its screen, which scrolls, over the frame's deck. */
function Grown({ mark, onClose, children }: { mark: GlyphName | undefined; onClose: () => void; children: ReactNode }) {
  const screen = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const [held, count] = useState(0);
  useLayoutEffect(() => {
    screen.current?.closest('[data-slot="grow-surface"]')?.setAttribute('data-cut-dialog', 'yours');
  }, []);
  useSecondBeat(screen);
  return (
    <>
      <div ref={screen} data-grown-screen className={GROWN_SCREEN}>
        <DeckGiven deck={{ place, close: onClose, count, given: untold }}>{children}</DeckGiven>
      </div>
      <div className="shrink-0 pt-2">
        <Deck kind="yours" mark={mark} isFilled={held > 0} place={setPlace} onClose={onClose} />
      </div>
    </>
  );
}

/**
 * A short form that grows out of its button where the button stands, in the frame of the board's dialog (`CutDialog`): the page behind is
 * still read, scrolled and pressed. It is always the person's move, in yellow. Its `Form` stands its buttons in the deck, and Close stands
 * there where nothing does. Escape and Cancel fold it back into the button, which takes the focus; a press outside does not. Where the
 * window is short the screen scrolls, and the title and the deck stay. What cannot be taken back is a `CutDialog`.
 * @param props.press The button it grows from, the kit's, a FAB included.
 * @param props.title Its title, and its name to a screen reader.
 * @param props.mark The glyph of what it is about, in its tab; the person's own unless given.
 * @param props.isOpen Whether it is open.
 * @param props.onOpenChange Told when the person opens it or folds it; never while `pending`.
 * @param props.pending Whether what it sent is out and nothing may fold it.
 * @param props.placement The way it grows and the corner it keeps, down from the button's start unless given.
 * @param props.width How wide it is, in pixels, where the window has the room.
 * @param props.children The form, drawn anew for each opening.
 */
export function CutGrow({
  press,
  title,
  mark,
  isOpen,
  onOpenChange,
  pending = false,
  placement,
  width = 384,
  children,
}: {
  press: ReactNode;
  title: string;
  mark?: GlyphName;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  pending?: boolean;
  placement?: GrowSurfacePlacement;
  width?: keyof typeof WIDTHS;
  children: ReactNode;
}) {
  const turn = (open: boolean) => {
    if (!pending) onOpenChange(open);
  };
  return (
    <GrowTrigger isOpen={isOpen} onOpenChange={turn}>
      {press}
      <GrowSurfaceRecipeContext value={cutGrowRecipe}>
        <GrowSurface head="title" title={title} placement={placement} className={cn('group/dialog', HUES.yours, WIDTHS[width])}>
          <Grown mark={mark} onClose={() => turn(false)}>
            {children}
          </Grown>
        </GrowSurface>
      </GrowSurfaceRecipeContext>
    </GrowTrigger>
  );
}
