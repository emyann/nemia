/**
 * The write record's door on the api: every request that writes, past the caller gate, is recorded once as it is answered
 * (`writeAudited`), whoever made it — the owner, Nemia, a step's session, another user, an anonymous client of the three open routes —
 * and the MCP port's writing tools too, which send their write to the `Api` through the app's own fetch. A write the guard refuses is
 * recorded as a failure; a request no token was presented for on an open route is recorded as the anonymous user, never as the owner the
 * gate takes it for. Reads are never recorded (`auditedOf`, proved by `contracts/audited.contract.ts`). Only what a take-back reads of a
 * body is kept (`off`, `round`, `base`, `step`), and the words a person gave with the write (`message` or `why`, of the endpoints
 * `SAYS_WORDS` names), from a clone, never the body. A failure to record is logged and never changes the answer.
 */
import { Cause, Effect, Exit } from 'effect';
import type { MiddlewareHandler } from 'hono';
import { auditRecorded } from 'agent-orchestrator';
import { READS_BY_POST, REQUEST_ATTRIBUTES, type ApiEndpointName } from 'objects';
import type { AuditedOf } from '../../contracts/audited.contract.ts';
import type { ApiEnv } from '../layer.ts';
import { answered } from '../caller/caller.ts';
import { endpointOf, endpointParams } from '../objects/endpoints.ts';

/**
 * Whether a request whose endpoint has `verb` is recorded: every write, no read, nothing no endpoint serves.
 * @param request The request's endpoint, by its verb.
 */
export const auditedOf: AuditedOf = (request) =>
  request.verb === 'create' || request.verb === 'update' || request.verb === 'patch' || request.verb === 'delete';

/** The endpoints whose take-back reads the body. */
const READS_BODY: readonly ApiEndpointName[] = ['runs.retry', 'runs.refresh', 'runs.approve'];

/** The endpoints whose body carries the caller's own words for the write, as `message` or `why`. */
const SAYS_WORDS: readonly ApiEndpointName[] = [
  'runs.retry',
  'runs.approve',
  'runs.hold',
  'runs.cancel',
  'runs.release',
  'server.pause',
  'server.allowBare',
  'proposals.decline',
];

/** What a take-back reads of a body, and the words given with the write. */
type TakeBackBody = { off: boolean; round: boolean; base: boolean; step: string | null; said: string | null };

/** The first of `message` and `why` that is a string, else null. */
const wordsOf = (read: Record<string, unknown>) =>
  typeof read.message === 'string' ? read.message : typeof read.why === 'string' ? read.why : null;

/**
 * What of a body the record reads, from a clone of the request: `off`, `round`, `base` and `step` for a take-back, and the caller's
 * words (`message`, else `why`); all left out where it is no JSON.
 */
async function takeBackBody(request: Request) {
  const none: TakeBackBody = { off: false, round: false, base: false, step: null, said: null };
  try {
    const body: unknown = await request.clone().json();
    if (typeof body !== 'object' || body === null) return none;
    const read = body as Record<string, unknown>;
    return {
      off: read.off === true,
      round: read.round === true,
      base: read.base === true,
      step: typeof read.step === 'string' ? read.step : null,
      said: wordsOf(read),
    };
  } catch {
    return none;
  }
}

/**
 * The middleware that records a write as it is answered: the request's endpoint, verb, the object its path names, who made it and the
 * status it was answered with, handed to the package (`auditRecorded`) after the rest of the request ran.
 * @param c The request's context, whose caller the gate put and whose runtime records.
 * @param next The rest of the request's handling, whose answer's status is the outcome.
 */
export const writeAudited: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const path = c.req.path;
  const endpoint = answered(path) ? endpointOf(c.req.method, path) : undefined;
  const attributes = endpoint === undefined ? undefined : REQUEST_ATTRIBUTES[endpoint.name as ApiEndpointName];
  if (
    endpoint === undefined ||
    attributes === undefined ||
    !auditedOf({ verb: attributes.verb }) ||
    READS_BY_POST.includes(endpoint.name as ApiEndpointName)
  )
    return next();
  const received = Date.now();
  const name = endpoint.name as ApiEndpointName;
  const read: TakeBackBody =
    READS_BODY.includes(name) || SAYS_WORDS.includes(name)
      ? await takeBackBody(c.req.raw)
      : { off: false, round: false, base: false, step: null, said: null };
  const { said, ...body } = read;
  await next();
  const exit = await c.var.runtime.runPromiseExit(
    auditRecorded({
      caller: c.var.presented === 'none' ? null : c.var.caller,
      received,
      path,
      verb: attributes.verb,
      endpoint: endpoint.name,
      resource: attributes.resource,
      subresource: attributes.subresource,
      params: endpointParams(endpoint, path),
      body,
      said: SAYS_WORDS.includes(name) ? said : null,
      code: c.res.status,
    }),
  );
  if (Exit.isFailure(exit) && !Cause.hasInterrupts(exit.cause))
    await c.var.runtime.runPromise(Effect.logWarning(`the write ${endpoint.name} was not recorded: ${Cause.pretty(exit.cause)}`));
};
