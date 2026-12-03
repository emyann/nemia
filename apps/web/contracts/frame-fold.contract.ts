/**
 * How the frame stands around its one sidebar and its one side sheet (`frameFold`, src/lib/frameFold.ts), from what holds now: how wide
 * the window is, whether the person keeps the sidebar open (the `sidebar_state` cookie's fold, as the frame's `FrameSidebarProvider` holds
 * it), whether the address's `?bar=` names a thing, whether they opened her sheet, and whether the page is her chat's own (`/chat`). The
 * sidebar is the same on every page: docked at the window's left, folded to its narrow rail of marks, or on a narrow screen the modal
 * drawer the menu button opens. One sheet at a time: what the bar names takes the sheet, and naming one closes her chat
 * (`HerSheetProvider`). At 1600 and wider the sheet stands beside the docked sidebar; narrower the sidebar folds to its rail while the
 * sheet is open, and stands as the person keeps it the moment the sheet closes. Level-triggered: the fold the sheet makes is never
 * written as the person's.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The window's width: narrower than a tablet (under 768, `useIsMobile`), 1600 and wider, or between. */
export type FrameWidth = 'narrow' | 'medium' | 'wide';

/** What the frame's fold is decided from. */
export type FrameAt = {
  readonly width: FrameWidth;
  /** The sidebar as the person last left it (`useFrameSidebar().open`): open, or folded by them with the menu button or Ctrl+B. */
  readonly sidebarOpen: boolean;
  /** The address's `?bar=` names a thing to show (`useBar().open`), on any page, hers included. */
  readonly barOpen: boolean;
  /** Her sheet was opened by her face and not closed since. */
  readonly sheetOpen: boolean;
  /** The page is her chat's own (`staticData.ownsChat`, `/chat`). */
  readonly ownsChat: boolean;
};

/**
 * The sidebar: docked at the window's left, whole; folded to its narrow rail of marks, by the person or by the docked sheet under 1600;
 * or, on a narrow screen, the modal drawer the menu button opens.
 */
export type SidebarForm = 'docked' | 'folded' | 'drawer';

/** The sheet: not drawn, docked in the frame's layout beside the page, or the kit's modal sheet over the page. */
export type SheetForm = 'none' | 'docked' | 'modal';

/** What the one sheet shows: nothing, what the address's `?bar=` names, or her chat. */
export type SheetShows = 'none' | 'bar' | 'her';

/** How the frame stands: its sidebar, its sheet and what the sheet shows. */
export type FrameFold = {
  readonly sidebar: SidebarForm;
  readonly sheet: SheetForm;
  readonly shows: SheetShows;
};

/** Her chat is wanted in the sheet: her face opened it, the page is not her chat's own, and no bar's thing has taken the sheet. */
const herShown = (at: FrameAt) => at.sheetOpen && !at.ownsChat && !at.barOpen;

/** The sheet is wanted: the address names a bar's thing, or her chat is wanted in it. */
const sheetWanted = (at: FrameAt) => at.barOpen || herShown(at);

/** The docked sheet takes the sidebar's room: under 1600, wider than narrow, while the sheet is wanted. */
const sheetTakesTheRoom = (at: FrameAt) => at.width === 'medium' && sheetWanted(at);

const frameFoldSpec = spec<(at: FrameAt) => FrameFold>({
  ensures: {
    sheetDrawnWhenSomethingIsShown: {
      description: 'The sheet is drawn exactly where the address names a bar, or her face opened her chat off her own page',
      condition: ({ input: [at], output }) => (output.sheet !== 'none') === sheetWanted(at),
    },
    theBarTakesTheSheet: {
      description: 'The sheet shows what the address names exactly where it names one, on every page, hers included',
      condition: ({ input: [at], output }) => (output.shows === 'bar') === at.barOpen,
    },
    herChatOnlyWithNoBar: {
      description: 'The sheet shows her chat exactly where her face opened it, off her own page, and the address names no bar',
      condition: ({ input: [at], output }) => (output.shows === 'her') === herShown(at),
    },
    showsNothingOnlyWhenNoSheet: {
      description: 'The sheet shows nothing exactly where it is not drawn',
      condition: ({ output }) => (output.shows === 'none') === (output.sheet === 'none'),
    },
    modalOnlyOnANarrowScreen: {
      description: 'The sheet floats modal over the page exactly on a narrow screen; wider, it is docked beside the page',
      condition: ({ input: [at], output }) => (output.sheet === 'modal') === (sheetWanted(at) && at.width === 'narrow'),
    },
    theSidebarIsADrawerOnlyOnANarrowScreen: {
      description:
        "The sidebar is the modal drawer exactly on a narrow screen, on every page, and stands at the window's left on every other",
      condition: ({ input: [at], output }) => (output.sidebar === 'drawer') === (at.width === 'narrow'),
    },
    aFoldedSidebarStaysFolded: {
      description: 'A sidebar the person folded stays folded, whether the sheet is open or not, wider than a narrow screen',
      condition: ({ input: [at], output }) => (at.width !== 'narrow' && !at.sidebarOpen ? output.sidebar === 'folded' : true),
    },
    theSheetFoldsTheSidebarUnderWide: {
      description:
        'Under 1600 the docked sheet folds the sidebar to its rail, whatever it shows, and the fold the person keeps is back once it closes',
      condition: ({ input: [at], output }) => (sheetTakesTheRoom(at) ? output.sidebar === 'folded' : true),
    },
    theSidebarIsDockedOtherwise: {
      description:
        'The sidebar is docked whole exactly where the person keeps it open, wider than a narrow screen, and no sheet under 1600 takes its room',
      condition: ({ input: [at], output }) =>
        (output.sidebar === 'docked') === (at.width !== 'narrow' && at.sidebarOpen && !sheetTakesTheRoom(at)),
    },
  },
});

/** `frameFold`'s type, which src/lib/frameFold.ts takes. */
export type FrameFoldOf = Implementation<typeof frameFoldSpec>;
