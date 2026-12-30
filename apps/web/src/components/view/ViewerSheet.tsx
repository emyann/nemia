/**
 * The viewer's sheet: a step's files, those its gate asks a yes for, or the pictures a branch changed, opened wide over the page, a tree
 * of them beside the one open (`ViewedFile`), as wide as the window lets it. It is a place of the address (`?view=`, `lib/viewAddress.ts`),
 * mounted once at the root: a link that opens it pushes the address, so Back closes it, and its Close takes the key out of the address. The
 * run is the page's or the bar's (`useViewedRun`). The sheet is the frame's own, so it opens from the press at once; what draws the file is
 * loaded when one is opened, the shape of its lines standing meanwhile. What it showed stays drawn while it closes, so it shrinks back into
 * its press.
 */
import { Suspense, useState } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useViewedRun } from '@/lib/useViewedRun';
import { type ViewedAt, viewClosed, viewOf, viewValue } from '@/lib/viewAddress';
import { SideSheet } from 'ui/ds';
import { loadedLater } from '../frame/loadedLater';
import { FileReading } from './FileReading';

const ViewedFile = loadedLater(() => import('./ViewedFile').then((m) => m.ViewedFile));

/** A file the sheet shows, of a run. */
type Viewed = { readonly run: string; readonly at: ViewedAt };

/** Whether two are the same file of the same run. */
const same = (a: Viewed, b: Viewed | null) => b !== null && a.run === b.run && viewValue(a.at) === viewValue(b.at);

/** The file the page's search names, or undefined where it names none. */
const viewIn = ({ view }: Record<string, unknown>) => (typeof view === 'string' ? viewOf(view) : undefined);

/** The sheet over every page, open while the address names a file (`?view=`). */
export function ViewerSheet() {
  const view = useRouterState({ select: (state) => viewIn(state.location.search as Record<string, unknown>) });
  const run = useViewedRun();
  const navigate = useNavigate();
  const [last, setLast] = useState<Viewed | null>(null);
  const now = view && run !== null ? { run, at: view } : null;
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
      title={shown.at.of === 'step' ? shown.at.step : 'Changed files'}
      className="w-screen sm:w-[min(var(--frame-max),calc(100vw-56px))]"
    >
      <Suspense fallback={<FileReading name={shown.at.path} />}>
        <ViewedFile run={shown.run} at={shown.at} />
      </Suspense>
    </SideSheet>
  );
}
