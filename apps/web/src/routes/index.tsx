import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { DEFAULT_NAMESPACE } from 'objects';
import { HomePage } from '@/components/home/HomePage';
import { factoriesQuery } from '@/lib/api/factories';
import { readinessQuery } from '@/lib/api/readiness';
import { openRunsQuery } from '@/lib/api/runs';
import { ensured } from '@/lib/ensured';
import { useHomeEntry } from '@/lib/useHomeEntry';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/** Home, inert until the readiness read says whether a fresh store goes on to the welcome (`useHomeEntry`). */
function Home() {
  const listsAFactory = (useQuery(factoriesQuery).data ?? []).some((f) => !f.default);
  const entry = useHomeEntry(listsAFactory);
  return <HomePage waiting={entry !== 'home'} />;
}

export const Route = createFileRoute('/')({
  /**
   * Starts the readiness read beside the others and waits on neither it nor its failure: Home is drawn without it, and inert until it
   * says whether the welcome is asked. Then waits for the factories and the runs not finished, every factory's, which the page counts;
   * and, while every factory is the default, for the default factory's own answer, which says whether it is listed, so no factory is
   * said missing before that answer.
   */
  loader: async ({ context }) => {
    const client = context.queryClient;
    void client.ensureQueryData(readinessQuery).catch(() => undefined);
    const [factories] = await Promise.all([
      ensured(() => client.ensureQueryData(factoriesQuery)),
      ensured(() => client.ensureQueryData(openRunsQuery())),
    ]);
    if (factories.every((f) => f.default)) await ensured(() => client.ensureQueryData(openRunsQuery(DEFAULT_NAMESPACE)));
  },
  staticData: { frame: 'reading' },
  component: Home,
  errorComponent: ({ error }) => <ReadTrouble what="the factories and their runs" error={error} className="p-4" />,
});
