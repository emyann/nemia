import { inATab, type Opens } from 'ui/facts/opens';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { useViewedRun } from './useViewedRun';
import { type RunFileAt, viewOpened, viewValue } from './viewAddress';

/** Whose a file is, by what the address says beside its path. */
type Whose<V> = V extends unknown ? Omit<V, 'path'> : never;

/** Whose files are opened: a step's own, those its gate asks a yes for, or the pictures a branch changed, and the run they are of. */
type Of = Whose<RunFileAt> & { readonly run: string };

/**
 * Where a file opens in the viewer's sheet, by its path, as the props a link takes: over this page by its address (`?view=`, a push that
 * keeps the page's scroll, so Back closes it) where the address names the files' run, and else, on a page that is no page of their run,
 * on the run's own page in a new tab, so an answer not yet sent at a gate is kept.
 * @param files Whose files they are.
 */
export function useViewer(files: Of) {
  const { run, ...whose } = files;
  const router = useRouter();
  const here = useViewedRun() === run;
  const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> });
  return (path: string) => {
    const view: RunFileAt = { ...whose, path };
    return (
      here
        ? {
            href: router.buildLocation({ to: '.', search: viewOpened(search, view) } as never).href,
            routerOptions: { resetScroll: false },
          }
        : inATab(`/runs/${encodeURIComponent(run)}?view=${encodeURIComponent(viewValue(view))}`)
    ) satisfies Opens;
  };
}
