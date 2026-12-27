/**
 * The viewer's sheet: a step's files opened wide over the page, a tree of them beside the one open (`ViewedFile`), as wide as the window lets it. It is a
 * place of the address (`?view=<step>/<path>`, `lib/viewAddress.ts`), mounted once at the root: a link that opens it pushes the address,
 * so Back closes it, and its Close takes the key out of the address. The run is the page's or the bar's (`useViewedRun`). The sheet is the
 * frame's own, so it opens from the press at once; what draws the file is loaded when one is opened, the shape of its lines standing
 * meanwhile. What it showed stays drawn while it closes, so it shrinks back into its press.
 */
import { lazy, Suspense, useState } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useViewedRun } from '@/lib/useViewedRun';
import { viewClosed, viewOf, viewValue } from '@/lib/viewAddress';
import { SideSheet } from '@/components/ui/ds';
import { FileReading } from './FileReading';

const ViewedFile = lazy(() => import('./ViewedFile').then((m) => ({ default: m.ViewedFile })));

/** A file the sheet shows, of a run. */
type Viewed = NonNullable<ReturnType<typeof viewOf>> & { readonly run: string };

/** Whether two are the same file of the same run. */
const same = (a: Viewed, b: Viewed | null) => b !== null && a.run === b.run && viewValue(a) === viewValue(b);

/** The sheet over every page, open while the address names a file (`?view=`). */
export function ViewerSheet() {
  const view = useRouterState({ select: (state) => viewOf((state.location.search as Record<string, unknown>).view) });
  const run = useViewedRun();
  const navigate = useNavigate();
  const [last, setLast] = useState<Viewed | null>(null);
  const now = view && run !== null ? { ...view, run } : null;
  if (now && !same(now, last)) setLast(now);
  const shown = now ?? last;
  if (!shown) return null;
  const close = () =>
    void navigate({ to: '.', search: (prev: Record<string, unknown>) => viewClosed(prev), replace: true, resetScroll: false });
  return (
    <SideSheet
      variant="modal"
      isOpen={now !== null}
      onClose={close}
      title={shown.step}
      className="w-screen sm:w-[min(var(--frame-max),calc(100vw-56px))]"
    >
      <Suspense fallback={<FileReading name={shown.path} />}>
        <ViewedFile run={shown.run} step={shown.step} path={shown.path} />
      </Suspense>
    </SideSheet>
  );
}
