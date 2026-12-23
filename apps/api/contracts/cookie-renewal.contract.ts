/**
 * Whether a request renews the board's sign-in (apps/api, src/server/renewal.ts, `cookieRenewed`, asked by `callerGate` in
 * src/caller/caller.ts once the request's token is judged live): the board's HttpOnly cookie (`TOKEN_COOKIE`) is set again with its
 * whole keeping (thirty days) on a read the cookie alone signed in, so a person who opens the board within thirty days of their last
 * visit never meets the page that asks for a token. Renewal sets the cookie the browser already sent: it mints nothing, widens nothing,
 * and no token's record changes.
 *
 * Only a user's sign-in is renewed, the owner's as any other's: a session's token kept in a browser's cookie lapses with the cookie,
 * never renewed. Only a read (`GET`) renews it, so a write keeps the one cookie its own handler sets or clears (`POST /api/session`,
 * `DELETE /api/session`, `POST /api/links/claim`), and only a request whose token came from the cookie: a bearer (the owner's `nemia`,
 * a session, an MCP host) has no cookie to renew. What ends it is left as it is: `Forget this browser's token` clears the cookie
 * (`DELETE /api/session`), and a token retired (`nemia token rm`) is refused `UnknownToken`, which clears it.
 * And Forget stays forgotten: a read the board sent before it but answered after it carries the token Forget cleared, which is marked
 * forgotten (`forgotten`) until it is signed in again, so its answer sets no cookie that would sign the browser back in.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CallerKind } from 'objects';

/**
 * What a request was judged by: `bearer`, its `Authorization: Bearer <token>`; `link`, a one-use link's secret, read on a file's upload
 * or a factory's export where it presents no bearer; `cookie`, the board's cookie, read where it presents neither; `none`, none of them.
 */
export type Presented = 'bearer' | 'link' | 'cookie' | 'none';

/** The method a read is sent with: the only one that renews. */
const READ = 'GET';

const cookieRenewedSpec = spec<(method: string, presented: Presented, caller: CallerKind, forgotten: boolean) => boolean>({
  ensures: {
    onlyAUsersSignInIsRenewed: {
      description: 'A sign-in a session holds, by the token its run gave it, is never renewed: only a user’s standing token is',
      condition: ({ input: [, , caller], output }) => !output || caller === 'user',
    },
    onlyTheCookieIsRenewed: {
      description: 'A request signed in by a bearer, an upload link or nothing sets no cookie: only the cookie the browser sent is renewed',
      condition: ({ input: [, presented], output }) => !output || presented === 'cookie',
    },
    onlyAReadRenews: {
      description: 'A write renews nothing, so the cookie a sign-in, a sign-out or a link’s claim sets is the only one its answer carries',
      condition: ({ input: [method], output }) => !output || method === READ,
    },
    forgottenIsNotRenewed: {
      description: 'A token Forget cleared from the browser is never set again, so a read answered after Forget signs nobody back in',
      condition: ({ input: [, , , forgotten], output }) => !output || !forgotten,
    },
    aUsersReadByCookieRenews: {
      description: 'A read a user’s cookie alone signed in, its token not forgotten, renews it, so a board in use stays signed in',
      condition: ({ input: [method, presented, caller, forgotten], output }) =>
        !(method === READ && presented === 'cookie' && caller === 'user' && !forgotten) || output,
    },
  },
});

/** `cookieRenewed`'s type, which `src/server/renewal.ts` takes: it then imports nothing of tsverify. */
export type CookieRenewed = Implementation<typeof cookieRenewedSpec>;
