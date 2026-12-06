/**
 * The audit group's handler (`objects`' `AuditGroup`): `GET /api/auditevents`, the record of the writes the api took, newest first, by
 * the user who made them and since when, a page at a time. The owner's alone: the roles refuse it to every other caller, as
 * `auditevents` is a resource only `admin` reaches (`ACCESS_RESOURCES`).
 */
import { auditRead } from 'agent-orchestrator';
import { Api } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';

export const auditHandlers = readsBounded(Api, 'audit', (handlers) =>
  handlers.handle('list', ({ query }) =>
    answered((s) =>
      s.inRequest(
        auditRead({
          user: query.user,
          since: query.since,
          limit: query.limit === undefined ? null : Number(query.limit),
          continue: query.continue,
        }),
      ),
    ),
  ),
);
