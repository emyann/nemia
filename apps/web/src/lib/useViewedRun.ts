import { useMatches, useRouterState } from '@tanstack/react-router';
import { barOf } from './bar';

/** The run whose files the address opens (`?view=<step>/<path>`): the page's, else the bar's, or null where it names none. */
export function useViewedRun() {
  const page = useMatches({
    select: (matches) => matches.flatMap((m) => ('runId' in m.params && typeof m.params.runId === 'string' ? [m.params.runId] : [])).at(-1),
  });
  const bar = useRouterState({ select: (state) => barOf((state.location.search as Record<string, unknown>).bar) });
  if (page) return page;
  return bar?.kind === 'run' || bar?.kind === 'step' ? bar.run : null;
}
