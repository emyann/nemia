import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Refusal } from '@/components/gate/Ask';
import { NewToken } from '@/components/token/NewToken';
import { TokenTable, TokensReading } from '@/components/token/TokenTable';
import { tokensQuery } from '@/lib/api/tokens';

/** Settings' Tokens, at /tokens: the person's standing tokens, each retired here. Its loader reads the list. */
export const Route = createFileRoute('/tokens')({
  staticData: { frame: 'reading' },
  loader: ({ context }) => context.queryClient.prefetchQuery(tokensQuery),
  component: TokensPage,
});

/**
 * The store's standing tokens (`GET /api/tokens`): each one's name, who holds it — yours, or the agent's — the factory it is bound to or
 * store-wide, the roles it holds, when it was minted and when it expires, with a Retire each (`TokenTable`), and above it the form that
 * creates one (`NewToken`). A token that is no person's, an agent's, is refused the list (403), said as the board says a refusal.
 */
function TokensPage() {
  const read = useQuery(tokensQuery);
  return (
    <article data-tokens-page={read.isError ? 'refused' : read.data ? 'loaded' : 'reading'} className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-title-large">Tokens</h1>
        <p className="text-body-medium text-on-surface-variant">Create a token for a program or an operator's session. Retire one here.</p>
      </header>
      <NewToken />
      {read.isError ? (
        <Refusal error={read.error} not="Not listed" />
      ) : !read.data ? (
        <TokensReading />
      ) : read.data.tokens.length === 0 ? (
        <p data-tokens-none className="text-body-medium text-on-surface-variant">
          No token is kept.
        </p>
      ) : (
        <TokenTable tokens={read.data.tokens} />
      )}
    </article>
  );
}
