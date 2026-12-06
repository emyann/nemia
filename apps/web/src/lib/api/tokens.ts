/**
 * The person's standing tokens (`GET /api/tokens`, `POST /api/tokens`, `DELETE /api/tokens/{name}`, the
 * package's `token ls`, `token add` and
 * `token rm`), read, created and retired through the objects' client as `objects` says them (`TokenList`,
 * `TokenMinted`, `Token`). A creation's
 * answer is the token itself, shown once by the form that asked and kept nowhere else: no query holds it.
 */
import { queryOptions } from '@tanstack/react-query';
import { SelfSubjectReview, Token, TokenList, TokenMinted, type TokenMint } from 'objects';
import { call, read, write } from './objects.ts';

export type { Token } from 'objects';

/**
 * The store's standing tokens, by name: read on each visit of the Tokens page and never polled, since a token is minted or retired by a
 * person, here or at the command line. A caller whose roles do not grant it is refused (403), which the page says.
 */
export const tokensQuery = queryOptions({
  queryKey: ['tokens'],
  queryFn: () => call((c) => c.tokens.list(), read(TokenList)),
  retry: false,
});

/** Who the api takes the caller to be (`GET /api/selfsubjectreview`): the user a new token signs in to start with. */
export const whoamiQuery = queryOptions({
  queryKey: ['whoami'],
  queryFn: () => call((c) => c.auth.whoami(), read(SelfSubjectReview)),
  retry: false,
});

/**
 * Creates a standing token, as the package's `token add` does. Answers the token as listed with the token itself, this once; rejects with
 * the api's refusal in full — a name already kept (409), a request the api cannot read (422), a token for a user who holds more
 * than the caller (403, `escalates`), or a credential of `owner` by another (403, `owner-credential`).
 * @param payload The token's name, factory, roles and expiry.
 */
export const mintToken = (payload: TokenMint) =>
  call((c) => c.tokens.mint({ payload }), write(TokenMinted, 'The token may be created: read the list again before creating it again.'));

/**
 * Retires the token `name`, as the package's `token rm` does: from then on it is refused as unknown, wherever it is kept. Answers the
 * token as it was listed; rejects with the api's refusal in full — a token retired elsewhere first (404), or a caller whose
 * roles do not grant it
 * (403).
 * @param name The token's name.
 */
export const retireToken = (name: string) =>
  call(
    (c) => c.tokens.retire({ params: { name } }),
    write(Token, 'The token may be retired: read the list again before retiring it again.'),
  );
