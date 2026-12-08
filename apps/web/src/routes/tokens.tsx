import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Refusal } from '@/components/gate/Ask';
import { Body, Title } from '@/components/ui/ds';
import { TokenTable, TokensReading } from '@/components/token/TokenTable';
import { tokensQuery } from '@/lib/api/tokens';

/** Settings' Tokens, at /tokens: the person's standing tokens, each opened in the side sheet. Its loader reads the list. */
export const Route = createFileRoute('/tokens')({
  staticData: { frame: 'reading' },
  loader: ({ context }) => context.queryClient.prefetchQuery(tokensQuery),
  component: TokensPage,
});

/**
 * The store's standing tokens (`GET /api/tokens`): each one's name, who holds it — yours, or the agent's — the factory it is bound to or
 * store-wide, the roles it holds, when it was minted and when it expires (`TokenTable`), a row opening the token in the side sheet,
 * where it is retired; the form that creates one is the sheet the head's Create token opens. A token that is no person's, an agent's,
 * is refused the list (403), said as the board says a refusal.
 */
function TokensPage() {
  const read = useQuery(tokensQuery);
  return (
    <article data-tokens-page={read.isError ? 'refused' : read.data ? 'loaded' : 'reading'} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Title size="large" component="h1">
          Tokens
        </Title>
        <Body size="medium" component="p" className="text-on-surface-variant">
          Tokens let a program or an operator's session reach this Nemia. Press one to see its details or retire it.
        </Body>
      </header>
      {read.isError ? (
        <Refusal error={read.error} not="Not listed" />
      ) : !read.data ? (
        <TokensReading />
      ) : read.data.tokens.length === 0 ? (
        <Body size="medium" component="p" data-tokens-none className="text-on-surface-variant">
          No token is kept.
        </Body>
      ) : (
        <TokenTable tokens={read.data.tokens} />
      )}
    </article>
  );
}
