/**
 * Nemia's side sheet and the frame's own state around it: whether her face opened it (`HerSheetProvider`, `useHerSheet`), whether the
 * person keeps the sidebar open and the narrow screen's drawer is open (`FrameSidebarProvider`, `useFrameSidebar`), how the frame stands
 * around that sheet (`useFrameFold`, which reads `frameFold` off the window's width, whether the person keeps the sidebar open, the
 * address's `?bar=`, her sheet and the page), and her chat's panel as the sheet holds it (`HerPanel`), with its own header. The sheet
 * itself is the frame's (`FrameSheet`), which shows what the address's `?bar=` names or her chat, one at a time.
 *
 * The fold the sheet makes under 1600 is read, never written: no `sidebar_state` cookie is written for it, and the sidebar comes back as
 * the person keeps it the moment the sheet closes. Her sheet stays open across pages, as the frame does.
 */
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMatches } from '@tanstack/react-router';
import { useNemiaPresence } from '@/components/nemia/useNemiaPresence';
import { useIsMobile } from '@/hooks/use-mobile';
import { nemiaQuery } from '@/lib/api/nemia';
import { openRunsQuery } from '@/lib/api/runs';
import { atWork } from '@/lib/footer';
import { askWords } from '@/lib/askNemia';
import { frameFold, sidebarCookie, sidebarOpenOf } from '@/lib/frameFold';
import { useMedia } from '@/lib/useMedia';
import { useBar } from '@/lib/useBar';
import { loadedLater } from './loadedLater';
import { SheetReading } from './SheetReading';
import type { AskAbout } from '../../../contracts/ask-nemia.contract.ts';
import { useNemiaChat } from '@/lib/useNemiaChat';
import { useNow } from 'ui/parts';

/** Her sheet as the frame holds it: open or not, and the presses that change it. */
type HerSheetState = {
  open: boolean;
  /** Her face's press: closes her where the sheet shows her, else shows her in it, closing what the address's `?bar=` names. */
  toggle: () => void;
  /** A page's press that opens her chat: shows her in the sheet whether or not she was shown, closing what the address's `?bar=` names. */
  show: () => void;
  close: () => void;
};

const HerSheetContext = createContext<HerSheetState | null>(null);

/**
 * Holds her sheet for the whole frame, so it stays open across pages. One sheet at a time: when the address comes to name a bar's thing
 * (a press, a link, Back), her open flag clears, so closing that bar leaves no sheet; her face shows her again, closing the bar.
 */
export function HerSheetProvider({ children }: { children?: ReactNode }) {
  const bar = useBar();
  const barOpen = bar.open !== undefined;
  const ownsChat = useOwnsChat();
  const [open, setOpen] = useState(false);
  const [barWas, setBarWas] = useState(barOpen);
  if (barOpen !== barWas) {
    setBarWas(barOpen);
    if (barOpen && open) setOpen(false);
  }
  const shown = open && !ownsChat && !barOpen;
  const closeBar = bar.close;
  const close = useCallback(() => setOpen(false), []);
  const show = useCallback(() => {
    setOpen(true);
    if (barOpen) closeBar();
  }, [barOpen, closeBar]);
  const toggle = useCallback(() => {
    if (shown) {
      close();
      return;
    }
    show();
  }, [shown, close, show]);
  const value = useMemo(() => ({ open, toggle, show, close }), [open, toggle, show, close]);
  return <HerSheetContext.Provider value={value}>{children}</HerSheetContext.Provider>;
}

/** Her sheet as the frame holds it, under `HerSheetProvider`. */
export function useHerSheet() {
  const held = useContext(HerSheetContext);
  if (held === null) throw new Error('useHerSheet must be used within a HerSheetProvider: wrap the frame in it, as __root.tsx does.');
  return held;
}

/**
 * A page's question to her about a factory over a range of days: puts its words in her composer, waiting for the person to send them,
 * and shows her sheet. Any page of the board may call it.
 */
export function useAskNemia() {
  const chat = useNemiaChat();
  const sheet = useHerSheet();
  const { ask } = chat;
  const { show } = sheet;
  return useCallback(
    (about: AskAbout) => {
      ask(askWords(about));
      show();
    },
    [ask, show],
  );
}

/** Whether the page is her chat's own: a matched route's `staticData` says it `ownsChat`. */
export function useOwnsChat() {
  return useMatches({ select: (matches) => matches.some((match) => match.staticData?.ownsChat) });
}

const ChatPanel = loadedLater(() => import('@/components/nemia/chat/ChatPanel').then((m) => m.ChatPanel));

/** The sidebar and the narrow screen's drawer as the frame holds them, and the presses that change them. */
type FrameSidebarState = {
  /** The window is narrower than a tablet, where the sidebar is a modal drawer. */
  narrow: boolean;
  /** The person keeps the sidebar open: unfolded by them, or never folded. */
  open: boolean;
  /** The narrow screen's drawer is open. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** The menu button's press, and Ctrl+B's: opens or closes the drawer on a narrow screen, else folds or unfolds the sidebar. */
  toggle: () => void;
};

const FrameSidebarContext = createContext<FrameSidebarState | null>(null);

/**
 * Holds the sidebar's fold and the narrow screen's drawer for the whole frame. The fold opens as this browser's `sidebar_state` cookie
 * last kept it (`sidebarOpenOf`), and a fold or an unfold by the person writes it again (`sidebarCookie`); the drawer is kept for the
 * visit alone. Ctrl+B, or Cmd+B, toggles them on every page.
 */
export function FrameSidebarProvider({ children }: { children?: ReactNode }) {
  const narrow = useIsMobile();
  const [open, setOpen] = useState(() => typeof document === 'undefined' || sidebarOpenOf(document.cookie));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggle = useCallback(() => {
    if (narrow) {
      setDrawerOpen((was) => !was);
      return;
    }
    const next = !open;
    setOpen(next);
    document.cookie = sidebarCookie(next);
  }, [narrow, open]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'b' || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  const value = useMemo(() => ({ narrow, open, drawerOpen, setDrawerOpen, toggle }), [narrow, open, drawerOpen, toggle]);
  return <FrameSidebarContext.Provider value={value}>{children}</FrameSidebarContext.Provider>;
}

/** The sidebar and the drawer as the frame holds them, under `FrameSidebarProvider`. */
export function useFrameSidebar() {
  const held = useContext(FrameSidebarContext);
  if (held === null)
    throw new Error('useFrameSidebar must be used within a FrameSidebarProvider: wrap the frame in it, as __root.tsx does.');
  return held;
}

/** How the frame stands now (`frameFold`), under `HerSheetProvider` and `FrameSidebarProvider`. */
export function useFrameFold() {
  const sheet = useHerSheet();
  const { open: sidebarOpen, narrow } = useFrameSidebar();
  const wide = useMedia('(min-width: 1600px)', true);
  const ownsChat = useOwnsChat();
  const barOpen = useBar().open !== undefined;
  return frameFold({
    width: narrow ? 'narrow' : wide ? 'wide' : 'medium',
    sidebarOpen,
    barOpen,
    sheetOpen: sheet.open,
    ownsChat,
  });
}

/** Her chat's panel as the frame's sheet holds it (`FrameSheet`), at the page at `path`; its code loads when she first opens. */
export function HerPanel({ path, onClose }: { path: string; onClose: () => void }) {
  const chat = useNemiaChat();
  const nemia = useQuery(nemiaQuery).data;
  const open = useQuery(openRunsQuery()).data;
  const now = new Date(useNow(30_000));
  const presence = useNemiaPresence(path);
  return (
    <Suspense fallback={<SheetReading label="Reading chat…" />}>
      <ChatPanel
        chat={chat}
        nemia={nemia}
        presence={presence}
        atWork={open ? atWork(open).sessions : 0}
        now={now}
        mode="sheet"
        onClose={onClose}
      />
    </Suspense>
  );
}
