import { createFileRoute } from '@tanstack/react-router';
import { NemiaPage } from '@/components/nemia/NemiaPage';
import { Body, Title } from '@/components/ui/ds';
import { nemiaQuery, nemiaMemoryQuery } from '@/lib/api/nemia';
import { policyQuery } from '@/lib/api/policy';
import { storeQuery } from '@/lib/api/store';

/**
 * Nemia's own page, at /nemia, which the line under her name in the sidebar opens: her bindings, her rules at Auto, her session, how to
 * reach her, what she spent, what she was allowed, and her memory. Its loader reads her bindings, her rules, her memory and the store.
 */
export const Route = createFileRoute('/nemia')({
  staticData: { frame: 'reading' },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.prefetchQuery(nemiaQuery),
      context.queryClient.prefetchQuery(policyQuery('nemia')),
      context.queryClient.prefetchQuery(nemiaMemoryQuery),
      context.queryClient.prefetchQuery(storeQuery),
    ]);
  },
  component: NemiaRoute,
});

/** The page: its head, then her parts. */
function NemiaRoute() {
  return (
    <article data-nemia-page-root className="flex flex-col gap-8">
      <header className="flex flex-col gap-1">
        <Title size="large" component="h1">
          Nemia
        </Title>
        <Body size="medium" colorRole="on-surface-variant">
          The store's own agent. She asks before what is yours.
        </Body>
      </header>
      <NemiaPage />
    </article>
  );
}
