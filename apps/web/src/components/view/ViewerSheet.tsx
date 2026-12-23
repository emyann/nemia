/**
 * The viewer's sheet: a file of a step drawn over the page by the viewer its kind and its name pick (`ViewedFile`), with the step's other
 * files a press away on either side. It is a place of the address (`?view=<step>/<path>`, `lib/viewAddress.ts`), mounted once at the
 * root: a link that opens it pushes the address, so Back closes it, and its Close takes the key out of the address. The run is the page's
 * (`/runs/<run>…`) or the bar's (`?bar=`). The sheet is the frame's own, so it opens from the press at once; what draws the file is
 * loaded when one is opened, the shape of its lines standing meanwhile.
 */
import { lazy, Suspense } from 'react';
import { useMatches, useNavigate, useRouterState } from '@tanstack/react-router';
import { barOf } from '@/lib/bar';
import { viewClosed, viewOf } from '@/lib/viewAddress';
import { Body, SideSheet } from '@/components/ui/ds';
import { FileReading } from './FileReading';

const ViewedFile = lazy(() => import('./ViewedFile').then((m) => ({ default: m.ViewedFile })));

/** The run the sheet's file is of: the page's, else the bar's. */
function useViewedRun() {
  const page = useMatches({
    select: (matches) => matches.flatMap((m) => ('runId' in m.params && typeof m.params.runId === 'string' ? [m.params.runId] : [])).at(-1),
  });
  const bar = useRouterState({ select: (state) => barOf((state.location.search as Record<string, unknown>).bar) });
  if (page) return page;
  return bar?.kind === 'run' || bar?.kind === 'step' ? bar.run : null;
}

/** The sheet over every page, open while the address names a file (`?view=`). */
export function ViewerSheet() {
  const view = useRouterState({ select: (state) => viewOf((state.location.search as Record<string, unknown>).view) });
  const run = useViewedRun();
  const navigate = useNavigate();
  if (!view || run === null) return null;
  const close = () =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => viewClosed(prev), replace: true, resetScroll: false });
  return (
    <SideSheet
      variant="modal"
      isOpen
      onClose={close}
      title={
        <Body size="large" component="h2" className="min-w-0 font-mono break-all">
          {view.path}
        </Body>
      }
      className="w-full sm:w-3xl"
    >
      <Suspense fallback={<FileReading name={view.path} />}>
        <ViewedFile run={run} step={view.step} path={view.path} />
      </Suspense>
    </SideSheet>
  );
}
