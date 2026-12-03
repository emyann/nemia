import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import { openRunsQuery } from '@/lib/api/runs';
import { factorySigns, sidebarFactories, sidebarRunsOf } from '@/lib/sidebar';

/**
 * What the sidebar and Home read once: the factories they list, the store-wide open runs, and each listed factory's signs off them.
 * @param open The factory the page sits in, none at the store's level.
 */
export function useFactoryLines(open: string | undefined) {
  const factories = useQuery(factoriesQuery);
  const runs = useQuery(openRunsQuery());
  const unnamed = factories.data !== undefined && factories.data.every((f) => f.default);
  const held = useQuery({ ...openRunsQuery(DEFAULT_NAMESPACE), refetchInterval: false, enabled: unnamed });
  const rows = useMemo(() => (runs.data ? sidebarRunsOf(runs.data) : []), [runs.data]);
  const listed = sidebarFactories(factories.data, held.data, open);
  const names = listed.map((factory) => factory.name);
  return {
    waiting: runs.data?.counts.waiting ?? 0,
    lines: listed.map((factory) => ({ factory, signs: factorySigns(factory, rows), names })),
  };
}
