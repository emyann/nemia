/**
 * Which requests the write record keeps (apps/api, src/audit/audit.ts, `auditedOf`): a request the caller gate let through, read by the
 * verb its endpoint has in `objects`' `REQUEST_ATTRIBUTES` (Kubernetes' verbs). Every write an
 * endpoint of the `Api` serves is kept — a create, an update, a patch or a delete — whoever made it, the owner, Nemia and a step's session
 * alike, and one presenting no token (a pairing asked or claimed, a first-visit link claimed) as the anonymous user. A read (a get, a
 * list, a watch) is never kept, and nor is a request no endpoint serves (`verb` null): the MCP port's own POST, a page of the board, a
 * 404. A tool of the port that writes is kept once, as the write it sends to the `Api` through the app's own fetch.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ResourceVerb } from 'objects';

/** A request as the record reads it: the verb of the endpoint that serves it, null where no endpoint of the `Api` does. */
export type AuditedRequest = { readonly verb: ResourceVerb | null };

/** Whether `verb` changes something: Kubernetes' four writing verbs. */
const writes = (verb: ResourceVerb | null) => verb === 'create' || verb === 'update' || verb === 'patch' || verb === 'delete';

const auditedOfSpec = spec<(request: AuditedRequest) => boolean>({
  ensures: {
    everyWriteIsKept: {
      description: 'A create, an update, a patch or a delete an endpoint of the Api serves is kept, whoever made it',
      condition: ({ input: [request], output }) => !writes(request.verb) || output,
    },
    noReadIsKept: {
      description: 'A get, a list or a watch is never kept',
      condition: ({ input: [request], output }) =>
        !(request.verb === 'get' || request.verb === 'list' || request.verb === 'watch') || !output,
    },
    nothingNoEndpointServesIsKept: {
      description: 'A request no endpoint of the Api serves — the MCP port’s own call, a board page, a 404 — is never kept',
      condition: ({ input: [request], output }) => request.verb !== null || !output,
    },
  },
});

/** `auditedOf`'s type, which `src/audit/audit.ts` takes: it then imports nothing of tsverify. */
export type AuditedOf = Implementation<typeof auditedOfSpec>;
