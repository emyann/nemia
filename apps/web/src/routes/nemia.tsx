import { createFileRoute } from '@tanstack/react-router';
import { NemiaPage } from '@/components/nemia/NemiaPage';
import { Body, Title } from '@/components/ui/ds';
import { nemiaQuery, nemiaMemoryQuery } from '@/lib/api/nemia';
import { policyQuery } from '@/lib/api/policy';
import { storeQuery } from '@/lib/api/store';

/**
 * Nemia's own page, at /nemia, which the line under her name in the sidebar opens: her bindings, her rules at Auto, her session, how to
 * reach her, what she spent and was allowed, and her memory. Its loader reads her bindings, her rules, her memory and the store's lines.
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
          The store's own agent, across every factory: where a binding names her she keeps a session of her own, and what waits on you — a
          gate, a step's question, a loop out of rounds — is asked of you first, as is a write that cannot be undone or changes your
          settings or a factory. The rest is hers. Bound to Admin, an answer the rules you confirmed allow is hers too.
        </Body>
      </header>
      <NemiaPage />
    </article>
  );
}
