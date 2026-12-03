/**
 * What the judgement of the roles bound to a caller reads of a request of the `Api` (`grantRequestOf`, `grantCallerOf`), beside the
 * floor's reading of the same request (`floor.ts`): the endpoint's verb, resource and sub-resource off objects' table of request
 * attributes, the name and factory its path names, and the run it reaches. The judgement is the package's (`grantOf`, proved), run for every
 * endpoint by the wrapper every group is built with (`readsBounded`, objects/answer-bound.ts).
 */
import type { GrantCaller, GrantRequest, ProposalCaller } from 'agent-orchestrator';
import { REQUEST_ATTRIBUTES, type ApiEndpointName } from 'objects';

/** `value` as a record of its keys, or none where it is no object. */
const partsOf = (value: unknown) => (typeof value === 'object' && value !== null ? (value as Readonly<Record<string, unknown>>) : {});

/** `value` as a string, or null where it is none. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : null);

/**
 * The request the endpoint `endpoint` is as the roles judge it, and the command word that reaches it: none where the table has no row
 * for it. A list whose query asks `watch` is a watch. The name is the path's `name`, else its `runId`; the factory the path's
 * `namespace`, else the caller's own where the path names the caller's own run; the run the name where the resource is `runs`.
 * @param endpoint The endpoint's name, `<group>.<endpoint>`.
 * @param params The request's path parameters.
 * @param query The request's query.
 * @param caller Who calls.
 */
export const grantRequestOf = (endpoint: string, params: unknown, query: unknown, caller: ProposalCaller) => {
  const row = (REQUEST_ATTRIBUTES as Readonly<Record<string, (typeof REQUEST_ATTRIBUTES)[ApiEndpointName] | undefined>>)[endpoint];
  if (row === undefined) return undefined;
  const path = partsOf(params);
  const asked = partsOf(query).watch;
  const name = textOf(path.name) ?? textOf(path.runId);
  const runId = textOf(path.runId);
  const own = caller.kind === 'agent' && runId !== null && caller.run === runId;
  const factory = textOf(path.namespace) ?? (own ? (caller.kind === 'agent' ? caller.factory : null) : null);
  const request = {
    verb: row.verb === 'list' && (asked === true || asked === 'true' || asked === '1') ? 'watch' : row.verb,
    resource: row.resource,
    subresource: row.subresource,
    name,
    factory,
    run: row.resource === 'runs' ? name : null,
  } satisfies GrantRequest;
  return { request, command: row.command };
};

/**
 * The caller as the judgement reads it: the person, or the subject an agent's token was minted for.
 * @param caller Who calls.
 */
export const grantCallerOf = (caller: ProposalCaller) =>
  (caller.kind === 'person'
    ? { kind: 'person' }
    : {
        kind: 'subject',
        holds: caller.holds ?? 'agent',
        name: caller.agent,
        factory: caller.factory ?? null,
        run: caller.run ?? null,
        step: caller.step ?? null,
        workflow: caller.workflow ?? null,
      }) satisfies GrantCaller;
