/**
 * The catalog of views (`GET /api/view-catalog`), which the forms list beside a view's box and a schema's, and a view filled before it is
 * saved (`POST /api/view-previews`), which they and a proposal draw.
 */
import { focusManager, queryOptions, skipToken } from '@tanstack/react-query';
import type { ResourceAttributes, ViewPreviewAsked } from 'objects';
import { oneAtATime } from './oneAtATime.ts';
import { views } from './objects.ts';

/** Every part a view may be written with and every shape a schema may name. It changes with the package, so once a visit. */
export const viewCatalogQuery = queryOptions({ queryKey: ['view-catalog'], queryFn: () => views.catalog(), staleTime: Infinity });

/** The call a preview makes, as the roles are asked of it: who may write definitions holds it. */
export const PREVIEW_CALL = { verb: 'create', resource: 'view-previews' } as const satisfies ResourceAttributes;

/** The board's turn at the preview: the api checks two samples at once for everyone, so this tab has one on its way at most. */
const inTurn = oneAtATime();

/** Waits until the tab is in view: a preview whose turn comes while it is hidden is asked once it is seen again, or aborted. */
const tabInView = (signal: AbortSignal) =>
  new Promise<void>((seen, dropped) => {
    if (focusManager.isFocused()) return seen();
    const leave = focusManager.subscribe((shown) => {
      if (!shown) return;
      leave();
      seen();
    });
    signal.addEventListener(
      'abort',
      () => {
        leave();
        dropped(signal.reason);
      },
      { once: true },
    );
  });

/**
 * A view filled as a closeout or a gate would serve it, or what is refused of it: kept a minute once nothing draws it, so the view a
 * person did not touch is not asked again, and never retried. A newer ask aborts it.
 * @param asked The schema, the view, what it is drawn for and the sample; null while there is nothing to ask.
 */
export const viewPreviewQuery = (asked: ViewPreviewAsked | null) =>
  queryOptions({
    queryKey: ['view-preview', asked],
    queryFn: asked === null ? skipToken : ({ signal }) => inTurn(() => tabInView(signal).then(() => views.preview(asked, signal)), signal),
    retry: false,
    staleTime: Infinity,
    gcTime: 60_000,
    refetchOnWindowFocus: false,
  });
