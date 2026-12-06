/**
 * The auth group's handler (`objects`' `AuthGroup`): who the caller is, as Kubernetes' SelfSubjectReview answers it.
 * - `GET /api/selfsubjectreview` — the name and groups the api knows the request's caller by. A user is its name, a session is
 *   `system:<what its token was minted for>:<its factory, or store>:<its name>`, and every caller is in `system:authenticated`. It writes
 *   nothing, so no floor judges it and no write record keeps it; `system:discovery` grants it to every caller.
 */
import { reviewOf } from 'agent-orchestrator';
import { Api } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';

export const authHandlers = readsBounded(Api, 'auth', (handlers) =>
  handlers.handle('whoami', () => answered(async (s) => reviewOf(s.caller))),
);
