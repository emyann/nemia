/**
 * The viewer's sheet: a step's files, those its gate asks a yes for, or the pictures a branch changed, opened wide over the page, a tree
 * of them beside the one open (`ViewedFile`), or a file of the list of every run's, alone (`ListedFile`), as wide as the window lets it.
 * It is a place of the address (`?view=`, `lib/viewAddress.ts`), mounted once at the root: a link that opens it pushes the address, so
 * Back closes it, and its Close takes the key out of the address. The run is the page's or the bar's (`useViewedRun`), and a listed file
 * needs none. The sheet is the frame's own, so it opens from the press at once; what draws the file is loaded when one is opened, the
 * shape of its lines standing meanwhile. What it showed stays drawn while it closes, so it shrinks back into its press.
 */
import { Suspense, useState } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useViewedRun } from '@/lib/useViewedRun';
import { type RunFileAt, type ViewedAt, viewClosed, viewOf, viewValue } from '@/lib/viewAddress';
import { SideSheet } from 'ui/ds';
import { loadedLater } from '../frame/loadedLater';
import { FileReading } from './FileReading';

const ViewedFile = loadedLater(() => import('./ViewedFile').then((m) => m.ViewedFile));
const ListedFile = loadedLater(() => import('./ListedFile').then((m) => m.ListedFile));

/** A file the sheet shows: one of a run, or one of the list, which names its own. */
type Viewed = { readonly run: string; readonly at: RunFileAt } | { readonly run: null; readonly at: Exclude<ViewedAt, RunFileAt> };

/** What the sheet shows of the address's `at` on a page of the run `run`: nothing for a file of a run where the page names none. */
const viewedOn = (run: string | null, at: ViewedAt | undefined) => {
  if (at === undefined) return null;
  if (at.of === 'product') return { run: null, at } satisfies Viewed;
  return run === null ? null : ({ run, at } satisfies Viewed);
};

/** What the sheet is called: its step, or what its files are. */
const titleOf = (at: ViewedAt) => (at.of === 'step' ? at.step : at.of === 'product' ? 'File' : 'Changed files');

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
  const now = viewedOn(run, view);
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
      title={titleOf(shown.at)}
      className="w-screen sm:w-[min(var(--frame-max),calc(100vw-56px))]"
    >
      <Suspense fallback={<FileReading name={shown.run === null ? 'file' : shown.at.path} />}>
        {shown.run === null ? <ListedFile name={shown.at.name} onRemoved={close} /> : <ViewedFile run={shown.run} at={shown.at} />}
      </Suspense>
    </SideSheet>
  );
}
