import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import { Button, Dialog, Modal } from 'ui/ds';
import { DialogContentRecipeContext } from 'ui/ds/components/DialogContent';
import { laidOutIn } from 'ui/facts/laidOut';
import { Glyph, type GlyphName } from 'ui/parts';
import { cn } from '@/lib/utils';
import { CutPress } from './CutButton';
import { DeckGiven, DeckRow } from './InDeck';
import { cutDialogRecipe } from './dialog.recipe.ts';

/**
 * What the decision a dialog asks is: `final`, one that cannot be taken back, in the failure colour; `yours`, one that is the person's
 * move, a gate or a form to send, in yellow; `plain`, any other question and words to read, in ink.
 */
export type DialogKind = 'final' | 'yours' | 'plain';

/** Each kind's colour and the ink on it, as its tab and its filled button read them. */
export const HUES: Record<DialogKind, string> = {
  final: '[--dialog-hue:var(--meaning-failure)] [--dialog-on:var(--meaning-on-failure)]',
  yours: '[--dialog-hue:var(--meaning-yours)] [--dialog-on:var(--meaning-on-yours)]',
  plain: '[--dialog-hue:var(--md-sys-color-on-surface)] [--dialog-on:var(--md-sys-color-background)]',
};

/** The mark of a kind that is no glyph of the navigation's: a warning's triangle, and a square that says it is only information. */
const SIGNS = { final: 'M12 3.5 21.5 20h-19z M12 10v4.5 M12 17.2v.3', plain: 'M4 4h16v16H4z M12 11v6 M12 7.5v.3' } as const;

/** How wide a dialog is drawn, never past the window less 16 pixels on each side. */
const WIDTHS = {
  520: 'w-[min(520px,calc(100vw-2rem))]',
  640: 'w-[min(640px,calc(100vw-2rem))]',
  736: 'w-[min(736px,calc(100vw-2rem))]',
  920: 'w-[min(920px,calc(100vw-2rem))]',
} as const;

/** The three corners that are not cut, each with the sides its tick draws and where the tick steps out from. */
const TICKS = [
  '-top-1 -left-1 border-t-[1.5px] border-l-[1.5px] [--tick-from:6px_6px]',
  '-bottom-1 -left-1 border-b-[1.5px] border-l-[1.5px] [--tick-from:6px_-6px]',
  '-right-1 -bottom-1 border-r-[1.5px] border-b-[1.5px] [--tick-from:-6px_-6px]',
];

/** Where the mark stands before the title, from the title's head, and in the tab, from the tab: its left and its top, in pixels. */
const [BEFORE_TITLE, IN_TAB] = [
  { left: 22, top: 23 },
  { left: 14, top: 10 },
];

/** The farthest the mark drops from the title, in pixels: past it, it would be seen as a streak, and it drops from just above the tab. */
const FARTHEST = 200;

/**
 * A question's one action: its words, what it does, and whether it is out or off. `cancel` is the way out's word, Cancel unless given, and
 * `leaves` whether it still closes the dialog while the action is out.
 */
interface DialogAction {
  readonly label: string;
  readonly onPress: () => void;
  readonly pending?: boolean;
  readonly isDisabled?: boolean;
  readonly cancel?: string;
  readonly leaves?: boolean;
}

/** What a field of a dialog holds now: whether it is chosen, or what it says. */
const heldBy = (field: Element) => {
  if (field instanceof HTMLInputElement && ['checkbox', 'radio'].includes(field.type)) return field.checked;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) return field.value;
  return `${field.getAttribute('aria-checked')} ${field.hasAttribute('aria-haspopup') ? field.textContent : ''}`;
};

/** What is a field of a dialog: what is typed in, ticked or chosen from, and the kit's own choices, which are buttons. */
const FIELDS = 'input, textarea, select, [role="radio"], [role="checkbox"], [role="switch"], [aria-haspopup="listbox"]';

/** What every field of `dialog` holds, in one text. */
const fieldsOf = (dialog: HTMLElement) => JSON.stringify([...dialog.querySelectorAll(FIELDS)].map(heldBy));

/**
 * Whether the person has given the dialog something a stray press would lose: a field that says other than when they first touched it
 * (`touch`, called before what they do takes effect, so that what a read brought in before is no change of theirs), or, from then on
 * (`give`), one they typed in or chose from, wherever it has gone since, and what the dialog holds says it was given.
 * @param dialog The dialog's own box.
 */
function useChanged(dialog: RefObject<HTMLElement | null>) {
  const before = useRef<{ box: HTMLElement; held: string } | null>(null);
  const given = useRef<HTMLElement | null>(null);
  return {
    give: () => {
      given.current = dialog.current;
    },
    touch: () => {
      const box = dialog.current;
      if (box && before.current?.box !== box) before.current = { box, held: fieldsOf(box) };
    },
    changed: () => {
      const box = dialog.current;
      if (box === null) return false;
      return given.current === box || (before.current?.box === box && fieldsOf(box) !== before.current.held);
    },
  };
}

/** Writes on `dialog` the way its mark has from before the title to the tab, or that it drops from just above the tab. */
function writeWay(dialog: HTMLElement) {
  const head = dialog.querySelector('[data-slot="dialog-content-header"], [data-slot="grow-surface-head"]');
  const tab = dialog.querySelector('[data-dialog-tab]');
  if (!head || !tab) return;
  const [from, to] = [laidOutIn(dialog, head), laidOutIn(dialog, tab)];
  const y = from.top + BEFORE_TITLE.top - to.top - IN_TAB.top;
  dialog.style.setProperty('--mark-x', `${from.left + BEFORE_TITLE.left - to.left - IN_TAB.left}px`);
  dialog.style.setProperty('--mark-y', `${y}px`);
  dialog.setAttribute('data-mark-way', -y > FARTHEST ? 'above' : 'title');
}

/**
 * The second beat of the frame (`moving.css`), a dialog's or a grown surface's: once the panel has settled, its own moves over, its box
 * (`data-cut-dialog`) is marked `data-settled`, and its mark, its tab and its ticks move from that. The panel has not started while
 * React Aria says it is entering, which it says of a grown surface only once that is placed, and which a grown surface hands to nothing
 * it holds: both are read from the panel, a frame at a time.
 * @param inside The box, or what stands in it.
 */
export function useSecondBeat(inside: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const box = inside.current?.closest<HTMLElement>('[data-cut-dialog]');
    if (box) writeWay(box);
  }, [inside]);
  useEffect(() => {
    const box = inside.current?.closest<HTMLElement>('[data-cut-dialog]');
    const panel = box?.closest('[data-slot="modal"], [data-slot="grow-surface"]');
    if (!box || !panel) return undefined;
    let isGone = false;
    const settle = () => {
      if (isGone) return;
      writeWay(box);
      box.setAttribute('data-settled', '');
    };
    let frame = 0;
    const start = () => {
      if (panel.matches('[data-entering], [data-slot="grow-surface"]:not([data-placement])')) frame = requestAnimationFrame(start);
      else void Promise.allSettled(panel.getAnimations().map((move) => move.finished)).then(settle);
    };
    start();
    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
    };
  }, [inside]);
}

/** The tab at the deck's left: a plate whose right edge leans, in the kind's colour, its mark, and four lines beside it where they fit. */
function Tab({ kind, mark }: { kind: DialogKind; mark: GlyphName | undefined }) {
  const glyph = mark ?? (kind === 'yours' ? 'roles' : undefined);
  return (
    <span aria-hidden data-dialog-tab className="relative h-10 w-16 shrink-0 self-end text-(--dialog-hue) @min-[360px]/deck:w-24">
      <svg viewBox="0 0 96 40" fill="none" stroke="currentColor" className="absolute top-0 left-0 h-10 w-24 overflow-visible">
        <path data-tab-plate pathLength={1} d="M.5 .5H48.5L64.5 39.5H.5Z" className="fill-surface-container-high" />
        <path
          data-tab-hatch
          d="M56.5 .5l16 39M62.5 .5l16 39M68.5 .5l16 39M74.5 .5l16 39"
          className="hidden opacity-75 @min-[360px]/deck:block"
        />
      </svg>
      <span data-tab-mark className="absolute top-2.5 left-3.5 size-5">
        {glyph ? (
          <Glyph name={glyph} className="[stroke-width:1.8]" />
        ) : (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="square" className="size-5">
            <path d={SIGNS[kind === 'final' ? 'final' : 'plain']} />
          </svg>
        )}
      </span>
    </span>
  );
}

/** The ticks of the three corners that are not cut, on the frame's outer edge, `--frame-edge` out from the box they stand in. */
function Ticks() {
  return (
    <span aria-hidden className="pointer-events-none absolute -inset-(--frame-edge)">
      {TICKS.map((corner) => (
        <span key={corner} data-dialog-tick className={cn('absolute size-2 border-on-surface', corner)} />
      ))}
    </span>
  );
}

/**
 * The frame's foot, a dialog's or a grown surface's: its ticks, its tab in the `kind`'s colour, and at the right its `action` after
 * Cancel; Close, where there is none and nothing stands in the deck.
 * @param props.isFilled Whether what the frame holds draws its own buttons in the deck.
 * @param props.place Given the box those are drawn in.
 */
export function Deck({
  kind,
  mark,
  action,
  isFilled,
  place,
  onClose,
}: {
  kind: DialogKind;
  mark: GlyphName | undefined;
  action?: DialogAction | undefined;
  isFilled: boolean;
  place: Ref<HTMLDivElement>;
  onClose: () => void;
}) {
  return (
    <>
      <Ticks />
      <div className="@container/deck">
        <div data-dialog-deck className="group/deck flex min-w-0 flex-wrap items-center gap-2">
          <Tab kind={kind} mark={mark} />
          {action && (
            <DeckRow>
              <Button variant="outlined" onPress={onClose} isDisabled={(action.pending ?? false) && !action.leaves}>
                {action.cancel ?? 'Cancel'}
              </Button>
              <CutPress pending={action.pending ?? false} isDisabled={action.isDisabled ?? false} onPress={action.onPress}>
                {action.label}
              </CutPress>
            </DeckRow>
          )}
          {!action && !isFilled && (
            <DeckRow>
              <Button variant="outlined" onPress={onClose}>
                Close
              </Button>
            </DeckRow>
          )}
          <div ref={place} className="contents" />
        </div>
      </div>
    </>
  );
}

/** What the open dialog is drawn from: `CutDialog`'s own. */
type OpenedProps = Pick<CutDialogProps, 'kind' | 'title' | 'question' | 'mark' | 'onClose' | 'action' | 'children'> & {
  kind: DialogKind;
  box: RefObject<HTMLDivElement | null>;
  onTouch: () => void;
  onGiven: () => void;
};

/** The dialog inside its panel: the kit's `Dialog` in the look's recipe, its deck filled. */
function Opened({ kind, title, question, mark, onClose, action, children, box, onTouch, onGiven }: OpenedProps) {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const [held, count] = useState(0);
  useSecondBeat(box);
  const inside = children !== undefined && children !== null && (
    <DeckGiven deck={{ place, close: onClose, count, given: onGiven }}>{children}</DeckGiven>
  );
  return (
    <div
      ref={box}
      data-cut-dialog={kind}
      className={cn('group/dialog', HUES[kind])}
      onPointerDownCapture={onTouch}
      onKeyDownCapture={onTouch}
      onClickCapture={onTouch}
      onChangeCapture={(event) => {
        if (event.currentTarget.contains(event.target)) onGiven();
      }}
    >
      <DialogContentRecipeContext value={cutDialogRecipe}>
        <Dialog
          title={title}
          supportingText={question}
          role={kind === 'final' ? 'alertdialog' : 'dialog'}
          actions={<Deck kind={kind} mark={mark} action={action} isFilled={held > 0} place={setPlace} onClose={onClose} />}
          {...(inside ? { children: inside } : {})}
        />
      </DialogContentRecipeContext>
    </div>
  );
}

interface CutDialogProps {
  /** What the decision is, which its tab and its filled button say in colour. */
  kind?: DialogKind;
  /** The dialog's title and its name to a screen reader. A final one's says what cannot be undone, since the tab is not read out. */
  title: string;
  /** A question's words, under its title. */
  question?: ReactNode;
  /** The glyph of what the dialog is about, in its tab; its kind's own mark unless given. */
  mark?: GlyphName;
  isOpen: boolean;
  onClose: () => void;
  /** Whether what it sent is out and nothing may close it. */
  pending?: boolean;
  width?: keyof typeof WIDTHS;
  /** Whether it grows from the look's yellow button, whose colour the kit cannot read. */
  fromYours?: boolean;
  /** A question's one action, in the deck. A form and an answer draw their own there (`Form`, `InDeck`). */
  action?: DialogAction;
  children?: ReactNode;
}

/**
 * The board's one dialog (`DESIGN.md`, *The dialog*): a cut frame that holds a black screen, its title and its question or a form's fields,
 * over a deck, with a tab at the deck's left in the colour of its `kind` and the buttons at its right, Cancel first and the action last.
 * With no action in the deck, Close stands there. The screen scrolls where the window is short; the title and the deck stay.
 *
 * Escape closes it, and a press outside does, but not a `final` one, nor one the person has written or answered in, which a stray press
 * would lose, though its field is folded away since. While `pending`, nothing does. It grows out of its press and shrinks back into it, as
 * every kit dialog does; then its mark drops into the tab, the tab draws its outline and the ticks step out, and under reduced motion it is
 * drawn settled. What it holds is drawn anew for each opening.
 */
export function CutDialog({ kind = 'plain', isOpen, onClose, pending = false, width = 520, fromYours = false, ...drawn }: CutDialogProps) {
  const box = useRef<HTMLDivElement>(null);
  const { touch, give, changed } = useChanged(box);
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      isDismissable={kind !== 'final' && !pending}
      isKeyboardDismissDisabled={pending}
      shouldCloseOnInteractOutside={() => !changed()}
      className={cn(WIDTHS[width], fromYours && 'from-yours')}
    >
      <Opened {...drawn} kind={kind} onClose={onClose} box={box} onTouch={touch} onGiven={give} />
    </Modal>
  );
}
