import { createFileRoute, redirect } from '@tanstack/react-router';
import { DEFAULT_NAMESPACE } from 'objects';
import { HomePage } from '@/components/home/HomePage';
import { factoriesQuery } from '@/lib/api/factories';
import { readinessQuery } from '@/lib/api/readiness';
import { readHarnessSkipped } from '@/lib/harnessSkip';
import { welcomeAsked } from '@/lib/welcome';
import { openRunsQuery } from '@/lib/api/runs';
import { ensured } from '@/lib/ensured';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

export const Route = createFileRoute('/')({
  /**
   * Sends a fresh store on to the welcome as it enters (`welcomeAsked`), decided once at that navigation; a readiness read that fails
   * sends nowhere.
   */
  beforeLoad: async ({ context, cause }) => {
    if (cause !== 'enter') return;
    const read = await context.queryClient.ensureQueryData(readinessQuery).catch(() => undefined);
    if (read !== undefined && welcomeAsked(read.pieces, readHarnessSkipped())) throw redirect({ to: '/welcome', replace: true });
  },
  /**
   * Waits for the factories and the runs not finished, every factory's, which the page counts; and, while every factory is the default,
   * for the default factory's own answer, which says whether it is listed, so no factory is said missing before that answer.
   */
  loader: async ({ context }) => {
    const client = context.queryClient;
    const [factories] = await Promise.all([client.ensureQueryData(factoriesQuery), ensured(() => client.ensureQueryData(openRunsQuery()))]);
    if (factories.every((f) => f.default)) await ensured(() => client.ensureQueryData(openRunsQuery(DEFAULT_NAMESPACE)));
  },
  staticData: { frame: 'reading' },
  component: HomePage,
  errorComponent: ({ error }) => <ReadTrouble what="the factories and their runs" error={error} className="p-4" />,
});
