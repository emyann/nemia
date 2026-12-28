import { useRouter, useRouterState } from '@tanstack/react-router';
import { useViewedRun } from './useViewedRun';
import { type ViewedAt, viewOpened, viewValue } from './viewAddress';

/** Whose files are opened: a step's own, or those its gate asks a yes for, and the run they are of. */
type Of = Pick<ViewedAt, 'of' | 'step'> & { readonly run: string };

/** Where a file opens: over this page, or in a new tab. */
export type Opens = { readonly opens: 'here' | 'tab'; readonly href: string };

/**
 * Where a file opens in the viewer's sheet, by its path, as a link takes it: over this page by its address (`?view=`, a push that keeps
 * the page's scroll, so Back closes it) where the address names the files' run, and else, on a page that is no page of their run, on the
 * run's own page in a new tab, so an answer not yet sent at a gate is kept.
 * @param files Whose files they are.
 */
export function useViewer(files: Of) {
  const { run, of, step } = files;
  const router = useRouter();
  const here = useViewedRun() === run;
  const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> });
  return (path: string) => {
    const view = { of, step, path };
    return (
      here
        ? { opens: 'here', href: router.buildLocation({ to: '.', search: viewOpened(search, view) } as never).href }
        : { opens: 'tab', href: `/runs/${encodeURIComponent(run)}?view=${encodeURIComponent(viewValue(view))}` }
    ) satisfies Opens;
  };
}

/**
 * The props of a link the kit draws, by where it opens.
 * @param link Where the file opens (`useViewer`).
 */
export const linked = (link: Opens) =>
  link.opens === 'here'
    ? { href: link.href, routerOptions: { resetScroll: false } }
    : { href: link.href, target: '_blank', rel: 'noreferrer' };
