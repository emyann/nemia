import { lazy, Suspense, useRef, useState, type CSSProperties } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { createRootRouteWithContext, Outlet, redirect, useMatches, useRouter, useRouterState } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { FrameGrid, type PageSpan } from '@/components/frame/FrameGrid';
import { FrameHeader } from '@/components/frame/FrameHeader';
import { FrameTabs } from '@/components/frame/FrameTabs';
import { FrameSheet } from '@/components/frame/FrameSheet';
import { FrameSidebarProvider, HerSheetProvider } from '@/components/frame/HerSheet';
import { Sidebar } from '@/components/frame/Sidebar';
import { MachineBar } from '@/components/frame/MachineBar';
import { ariaNavigate } from '@/components/nav/ariaNavigate';
import { tabsOf } from '@/components/nav/nav';
import { factoryRedirect } from '@/lib/factoryAddress';
import { LinkRefusal } from '@/components/frame/LinkRefusal';
import { NewerRelease } from '@/components/frame/NewerRelease';
import { SetupBanner } from '@/components/frame/SetupBanner';
import { MotionRoot, PageFade, ProgressLine } from '@/components/look';
import { SnackbarRegion } from '@/components/ui/ds';
import { barSearch } from '@/lib/bar';
import { pageWayOf } from '@/lib/motion';
import { trySearch } from '@/lib/tryAddress';
import { viewOf, viewSearch } from '@/lib/viewAddress';
import { useFeed } from '@/lib/useFeed';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { useFrameSize } from '@/lib/useFrameSize';
import { useScrollMark } from '@/lib/useScrollMark';

const ViewerSheet = lazy(() => import('@/components/view/ViewerSheet').then((m) => ({ default: m.ViewerSheet })));

/** Where the router's devtools button stands in a dev build: beside the query's, over the machine bar's left end. */
const ROUTER_TOOLS_AT: CSSProperties = { left: '4.5rem', bottom: '2.5rem' };

/**
 * The search every page reads: what the bar shows (`bar`), the try each step shows (`try`), and the file the viewer's sheet shows
 * (`view`). An address of before the factory's paths, which named its factory in `?factory=`, is loaded again at its path
 * (`factoryRedirect`), in its place in the history, so Back does not return to it.
 */
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  validateSearch: (search: Record<string, unknown>) => ({ ...barSearch(search), ...trySearch(search), ...viewSearch(search) }),
  beforeLoad: ({ location }) => {
    const href = factoryRedirect(location.pathname, location.search);
    if (href !== undefined) throw redirect({ href, replace: true });
  },
  component: Root,
});

/**
 * The frame of every page, its regions in a row: the sidebar at the left (`Sidebar`), the same on every page with every factory in it,
 * folded where the person folds it (the menu button, Ctrl+B on every page, this browser's `sidebar_state` cookie, `sidebarOpenOf`, held
 * by `FrameSidebarProvider`) and by the docked sheet under 1600 (`frameFold`), a modal drawer on a narrow screen; then the page's column:
 * its head (`FrameHeader`), as tall as `--frame-top`, naming the page, a thin line under it while the next page is on its way and no route
 * draws a pending page of its own (`ProgressLine`), then the frame's lines: the line saying a newer release is out
 * where one is (`NewerRelease`), the line saying a run waits on a piece the server misses, linking to Setup (`SetupBanner`), and a
 * first-visit link refused on a board that asks no token (`LinkRefusal`). The shell is as tall as the window and the page's column is the
 * one thing that scrolls, between the head and the machine bar, which never move: the window has no scroll lane to lock, so opening a
 * menu moves nothing. The lines are measured as they come and go into `--frame-lines`, which a page that fills the window takes off its
 * height beside `--frame-top` and `--frame-foot`, so no page's height assumes they are not there. Then the page, under the strip of its
 * place's tabs, Settings' or the Library's, on a tab's page (`FrameTabs`, `tabsOf`), in the frame's grid (`FrameGrid`), the content area
 * fluid up to `--frame-max` and centred past it, the head and the tabs sharing its edges, by the span the deepest matched route's
 * `staticData.frame` names (`wide` by default), and bare for `bleed`. The page alone comes in when the path changes (`PageFade`, keyed by
 * the path drawn), sliding along its strip the way the person went or rising (`pageWayOf`), the frame around it staying still. The strip
 * is read at the page last loaded, so a page going away is not redrawn under its destination's strip. The page's column (`<main
 * data-frame-page>`) is the named container `@container/page`, and a page lays out by it (`@<size>/page:`), never by the window: beside
 * the pane and the docked sheet it is narrower than the window (`test/page-room.test.ts`). At the right of the frame's row, the frame's
 * one side sheet (`FrameSheet`): docked, the third pane at 1600 and wider, or the kit's modal sheet on a narrow screen. It shows one
 * thing at a time: what the address's `?bar=` names (`OpenBar`), the same on every page, which a link to another page, carrying no `bar`,
 * closes; or else her chat, which her face, first in the sidebar, opens in place of the bar, held over the whole frame
 * (`HerSheetProvider`) so it stays open across pages, and closed when the address comes to name a bar. On a page whose route's
 * `staticData` says it `ownsChat`, the chat page, her chat is never drawn in the sheet, the page being the panel itself. Under the row,
 * across the whole window, the machine bar (`MachineBar`), as tall as `--frame-foot`: what the machine is doing, its gauges and the pause
 * of every factory. The frame follows the workflow feed once for the whole page: what moves on it is read again at once, the polls slow
 * while its stream is open, and the gauges say which. Her chat is held over the whole frame too (`NemiaChatProvider`), one stream of hers
 * for the visit, which the sheet and the chat page both read, so neither a navigation nor a bar taking the sheet closes it or opens
 * another. Over the page, the viewer's sheet shows the step's file the address's `?view=` names (`ViewerSheet`), its own place, which
 * Back closes, and loaded once an address names a file. Over the machine bar, the frame's one host of the kit's snackbar
 * (`SnackbarRegion`), where a write whose thing leaves the page says so (`sayWritten`), so a snackbar outlives the page that wrote it.
 * The devtools of a dev build sit over the machine bar's left end. React Aria's `RouterProvider` sends every React Aria link, pressed
 * with Enter or clicked, through the router, so no link loads the whole page again.
 */
function Root() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  const shown = useRouterState({ select: (state) => state.resolvedLocation?.pathname ?? state.location.pathname });
  const [pages, setPages] = useState({ was: shown, now: shown });
  if (pages.now !== shown) setPages({ was: pages.now, now: shown });
  const way = pageWayOf(tabsOf(shown)?.tabs.map((tab) => tab.to) ?? [], pages.was, shown);
  const frame = useMatches({
    select: (matches) => matches.reduce<PageSpan>((span, match) => match.staticData?.frame ?? span, 'wide'),
  });
  const viewing = useRouterState({ select: (state) => viewOf((state.location.search as Record<string, unknown>).view) !== undefined });
  const onItsWay = useRouterState({
    select: (state) => state.status === 'pending' && !state.matches.some((match) => match.status === 'pending'),
  });
  const router = useRouter();
  const feed = useFeed();
  useScrollMark();
  const lines = useRef<HTMLDivElement>(null);
  const linesHeight = useFrameSize(lines, true).height;

  return (
    <MotionRoot>
      <AriaRouterProvider navigate={ariaNavigate(router)}>
        <NemiaChatProvider>
          <HerSheetProvider>
            <FrameSidebarProvider>
              <div className="flex h-svh w-full flex-col overflow-hidden">
                <div data-frame-row className="flex min-h-0 w-full flex-1">
                  <Sidebar path={path} />
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col" style={{ '--frame-lines': `${linesHeight}px` } as CSSProperties}>
                    <FrameHeader path={path} />
                    <div className="relative">{onItsWay && <ProgressLine label="Reading page…" />}</div>
                    <main
                      data-frame-page
                      className="@container/page relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background"
                    >
                      <div ref={lines} data-frame-lines>
                        <NewerRelease />
                        <SetupBanner path={path} />
                        <div className="px-4 py-2 empty:hidden">
                          <LinkRefusal />
                        </div>
                      </div>
                      <FrameTabs path={shown}>
                        <PageFade key={shown} way={way} className="flex min-h-0 flex-1 flex-col">
                          {frame === 'bleed' ? (
                            <Outlet />
                          ) : (
                            <FrameGrid span={frame}>
                              <Outlet />
                            </FrameGrid>
                          )}
                        </PageFade>
                      </FrameTabs>
                    </main>
                  </div>
                  <FrameSheet path={path} feed={feed} />
                </div>
                <MachineBar path={path} feed={feed} />
                {viewing && (
                  <Suspense fallback={null}>
                    <ViewerSheet />
                  </Suspense>
                )}
                <SnackbarRegion className="bottom-[calc(var(--frame-foot)+1rem)]" />
              </div>
            </FrameSidebarProvider>
          </HerSheetProvider>
        </NemiaChatProvider>
        <ReactQueryDevtools buttonPosition="bottom-left" />
        <TanStackRouterDevtools position="bottom-left" toggleButtonProps={{ style: ROUTER_TOOLS_AT }} />
      </AriaRouterProvider>
    </MotionRoot>
  );
}
