/**
 * The deck of the dialog a thing stands in (`CutDialog`, or `CutGrow` where it grew in place): where its buttons go. What the dialog
 * holds knows what its press needs, a form its draft say, so it draws the press itself, in the deck, by a portal (`InDeck`). A press that
 * sends a form there is tied to it by the `form` attribute, so Enter in a field still sends it.
 */
import { createContext, useContext, useEffect, useLayoutEffect, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { HeadingContext } from 'react-aria-components';
import { Button } from 'ui/ds';

/** A dialog's deck, as `CutDialog` and `CutGrow` hand it to what they hold. */
interface Deck {
  /** Where the buttons are drawn, null until the deck is. */
  readonly place: HTMLElement | null;
  /** What the dialog's Cancel does where what stands in the deck gives none. */
  readonly close: () => void;
  /** Sets how many things stand in the deck: with none, the dialog draws Close there. */
  readonly count: Dispatch<SetStateAction<number>>;
  /** Says the person has given an answer no field holds, so that a press outside leaves the dialog from then on. */
  readonly given: () => void;
}

/** The deck, and the title's slot the dialog hands down, which another dialog opened from inside it hands down anew. */
const DeckContext = createContext<(Deck & { readonly heading: unknown }) | null>(null);

/** Whether what is drawn here stands in a deck, where the filled button takes the dialog's colour (`CutButton`). */
export const StandsInDeck = createContext(false);

/**
 * Hands a dialog's deck to what it holds, and is drawn inside the kit's `Dialog`, whose title's slot it reads.
 * @param props.deck The deck.
 * @param props.children What the dialog holds.
 */
export function DeckGiven({ deck, children }: { deck: Deck; children: ReactNode }) {
  const heading = useContext(HeadingContext);
  return (
    <DeckContext value={{ ...deck, heading }}>
      <StandsInDeck value={false}>{children}</StandsInDeck>
    </DeckContext>
  );
}

/**
 * The deck of the dialog this stands in, null where it stands in none: a popover or a sheet opened from inside a dialog is a React Aria
 * dialog of its own, which hands down a title's slot of its own, and a form grown there (`CutGrow`) hands down its own deck.
 */
export function useDeck() {
  const deck = useContext(DeckContext);
  const heading = useContext(HeadingContext);
  return deck !== null && deck.heading === heading ? deck : null;
}

/**
 * Tells the dialog this stands in, where it stands in one, that the person has answered in a way no field of it shows for good, so that a
 * press outside no longer closes it.
 * @param isGiven Whether they have.
 */
export function useGiven(isGiven: boolean) {
  const given = useDeck()?.given;
  useEffect(() => {
    if (isGiven) given?.();
  }, [isGiven, given]);
}

/**
 * The buttons of a form or an answer, by the surface it stands in. In a dialog they stand in its deck: Cancel, then `children`, with
 * `aside` after the tab; anywhere else `children` are drawn in place, alone.
 * @param props.children The buttons, the action last, told whether they stand in a deck.
 * @param props.aside What the deck says beside its buttons; a caller that is drawn in place says it itself.
 * @param props.busy Whether Cancel is off, a send being out.
 * @param props.onCancel What Cancel does, the dialog's own close where none is given.
 */
export function InDeck({
  children,
  aside,
  busy = false,
  onCancel,
}: {
  children: (inDeck: boolean) => ReactNode;
  aside?: ReactNode;
  busy?: boolean;
  onCancel?: (() => void) | undefined;
}) {
  const deck = useDeck();
  const count = deck?.count;
  useLayoutEffect(() => {
    count?.((held) => held + 1);
    return () => count?.((held) => held - 1);
  }, [count]);
  if (deck === null) return children(false);
  if (deck.place === null) return null;
  return createPortal(
    <DeckRow aside={aside}>
      <Button variant="outlined" onPress={onCancel ?? deck.close} isDisabled={busy}>
        Cancel
      </Button>
      {children(true)}
    </DeckRow>,
    deck.place,
  );
}

/**
 * What stands in a deck after its tab: `aside`, then the buttons at the right, which wrap in their order, and go under the tab only where
 * the widest of them does not fit beside it.
 * @param props.aside What is said beside the buttons.
 * @param props.children The buttons.
 */
export function DeckRow({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <StandsInDeck value>
      {aside && <div className="flex min-w-0 flex-[1_1_10rem] flex-wrap items-center gap-3 wrap-anywhere">{aside}</div>}
      <div className={`flex min-w-min flex-wrap items-center justify-end gap-2 ${aside ? 'ml-auto' : 'flex-[1_1_0]'}`}>{children}</div>
    </StandsInDeck>
  );
}
