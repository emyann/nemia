/**
 * A file opened in the viewer's sheet, kept in the address: one a step has (`?view=<step>/<path>`) or one its gate asks a yes for
 * (`?view=.gate/<step>/<path>`), so the sheet is a place of its own: a link opens it, and Back closes it, since it is opened by a push
 * (`viewOpened`). Validated at the root beside `bar` (`viewSearch`). Pure.
 */
import type { ViewedAt, ViewOf } from '../../contracts/view-address.contract.ts';

export type { ViewedAt } from '../../contracts/view-address.contract.ts';

/** What a gate's address starts with, which no step's name does. */
const GATE = '.gate/';

/**
 * The file `value` names, split at the first `/` after what tells a gate's (the path keeps its own); none without a step or a path.
 * @param value The address's `view`.
 */
export const viewOf: ViewOf = (value) => {
  const gates = value.startsWith(GATE);
  const named = gates ? value.slice(GATE.length) : value;
  const slash = named.indexOf('/');
  if (slash <= 0) return undefined;
  const path = named.slice(slash).slice(1);
  return path === '' ? undefined : { of: gates ? 'gate' : 'step', step: named.slice(0, slash), path };
};

/**
 * How `view` is written in the address, which `viewOf` reads back.
 * @param view The file the sheet shows.
 */
export const viewValue = (view: ViewedAt) => `${view.of === 'gate' ? GATE : ''}${view.step}/${view.path}`;

/**
 * The root route's `view`: a value that names a file, and nothing else.
 * @param search The root route's search, as the router hands it.
 */
export const viewSearch = (search: Record<string, unknown>) =>
  (typeof search.view === 'string' && viewOf(search.view) ? { view: search.view } : {}) satisfies { view?: string } as { view?: string };

/**
 * The search that opens `view` over the page whose search is `search`, every other key kept: navigated to as a new entry of the history
 * (a push, never `replace`), so Back closes the sheet; and the search that closes it, for a close that is no Back.
 * @param search The page's search.
 * @param view The file to open.
 */
export const viewOpened = <S extends object>(search: S, view: ViewedAt) => ({ ...search, view: viewValue(view) });

/**
 * The search that closes the sheet, for a close that is no Back: `search` without its `view`, every other key kept.
 * @param search The page's search.
 */
export function viewClosed<S extends { view?: string }>(search: S) {
  const { view: _view, ...rest } = search;
  return rest;
}
