/**
 * The tokens group's handlers (`objects`' `TokensGroup`): the standing tokens listed, minted and retired, each judged by the roles bound to
 * the caller like any call, through the package's entries (`TOKEN_LS`, `TOKEN_ADD`, `TOKEN_RM`) run with `inRequest`, each
 * refusal answered by
 * the one map (`answeredWrite`, objects/refused.ts).
 * - `GET /api/tokens` — the standing tokens the store keeps, by name, each with the user it signs in and the roles bound to that user,
 *   never a token or its digest.
 * - `POST /api/tokens` — a token minted under `name` that signs in `user`, expiring at `expiresAt` (left out: never), minted by the
 *   caller. Answered 201 with the token, this once. 403 `escalates` where the user holds a permission the caller does not for as long, and
 *   `OwnerCredential` for a token of `owner` by another caller; 409 for a name already kept, 422 for a name or a user that is none, or an
 *   `expiresAt` that is no time after now.
 * - `DELETE /api/tokens/:name` — the token named retired: a request presenting it is refused from then on. 403 `OwnerCredential` for a
 *   token of `owner` by another caller; 404 for none of that name.
 */
import { TOKEN_ADD, TOKEN_LS, TOKEN_RM, mintJudged, retireJudged, reviewOf } from 'agent-orchestrator';
import { Api } from 'objects';
import { grantCallerOf } from '../caller/index.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { answeredWrite } from '../objects/refused.ts';

export const tokensHandlers = readsBounded(Api, 'tokens', (handlers) =>
  handlers
    .handle('list', () => answeredWrite((s) => s.inRequest(TOKEN_LS.handler({}))))
    .handle('mint', ({ payload }) =>
      answeredWrite(async (s) => {
        await s.inRequest(mintJudged(grantCallerOf(s.caller), payload.user, payload.expiresAt));
        return s.inRequest(TOKEN_ADD.handler({ ...payload, mintedBy: reviewOf(s.caller).status.userInfo.username }));
      }),
    )
    .handle('retire', ({ params }) =>
      answeredWrite(async (s) => {
        await s.inRequest(retireJudged(grantCallerOf(s.caller), params.name));
        return s.inRequest(TOKEN_RM.handler({ name: params.name }));
      }),
    ),
);
