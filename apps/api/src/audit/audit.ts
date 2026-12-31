/**
 * The write record's door on the api: every request that writes, past the caller gate, is recorded once as it is answered
 * (`writeAudited`), whoever made it — the owner, Nemia, a step's session, another user, an anonymous client of the three open routes —
 * and the MCP port's writing tools too, which send their write to the `Api` through the app's own fetch. A write the guard refuses is
 * recorded as a failure; a request no token was presented for on an open route is recorded as the anonymous user, never as the owner the
 * gate takes it for. Reads are never recorded (`auditedOf`, proved by `contracts/audited.contract.ts`), nor is a preview, which writes
 * nothing (`?dryRun=All`, or its endpoint's `previewKey` true in the body). Of a body, only what a take-back reads (`off`, `round`,
 * `base`, `step`), the words given with the write and that key are read, from a clone, each by its key and only for the endpoints that
 * take one (`READS_BODY`, `WORDS_IN`): a body that carries a secret is never read. A failure to record is logged and never changes the
 * answer.
 */
import { Cause, Effect, Exit } from 'effect';
import type { MiddlewareHandler } from 'hono';
import { auditRecorded, callerActingIn, type ProposalCaller } from 'agent-orchestrator';
import { DRY_RUN_ALL, READS_BY_POST, REQUEST_ATTRIBUTES, type ApiEndpointName } from 'objects';
import type { AuditedOf } from '../../contracts/audited.contract.ts';
import type { ApiEnv } from '../layer.ts';
import { answered } from '../caller/caller.ts';
import { grantRequestOf } from '../caller/grant.ts';
import { endpointOf, endpointParams, type Endpoint } from '../objects/endpoints.ts';

/**
 * Whether a request whose endpoint has `verb` is recorded: every write, no read, nothing no endpoint serves.
 * @param request The request's endpoint, by its verb.
 */
export const auditedOf: AuditedOf = (request) =>
  request.verb === 'create' || request.verb === 'update' || request.verb === 'patch' || request.verb === 'delete';

/** The endpoints whose take-back reads the body. */
const READS_BODY: readonly ApiEndpointName[] = ['runs.retry', 'runs.refresh', 'runs.approve'];

/** What a take-back reads of a body. */
type TakeBackBody = { off: boolean; round: boolean; base: boolean; step: string | null };

/** The key of its body that holds the words given with a write, for each endpoint that takes some; every other endpoint keeps none. */
const WORDS_IN: Partial<Record<ApiEndpointName, string>> = {
  'server.pause': 'why',
  'server.allowBare': 'why',
  'runs.hold': 'why',
  'runs.assign': 'why',
  'runs.approve': 'message',
  'runs.retry': 'message',
  'runs.refresh': 'message',
  'runs.condition': 'message',
  'runs.duty': 'message',
  'runs.say': 'text',
  'runs.create': 'brief',
  'cards.start': 'brief',
  'proposals.create': 'title',
  'proposals.undo': 'title',
  'proposals.decline': 'message',
};

/** A request's body, from a clone: its keys, or none where it is no JSON object. */
async function keysOf(request: Request) {
  try {
    const body: unknown = await request.clone().json();
    return typeof body === 'object' && body !== null ? (body as Readonly<Record<string, unknown>>) : {};
  } catch {
    return {};
  }
}

/** What the record reads of a write's body: what its take-back reads, the words given with it, and whether it only asks for a preview. */
async function bodyRead({ name, previewKey }: Endpoint, request: Request) {
  const endpoint = name as ApiEndpointName;
  const key = WORDS_IN[endpoint];
  const takesBack = READS_BODY.includes(endpoint);
  const read: Readonly<Record<string, unknown>> = takesBack || key !== undefined || previewKey !== undefined ? await keysOf(request) : {};
  const words = key === undefined ? undefined : read[key];
  const body: TakeBackBody = {
    off: takesBack && read.off === true,
    round: takesBack && read.round === true,
    base: takesBack && read.base === true,
    step: takesBack && typeof read.step === 'string' ? read.step : null,
  };
  return { body, words: typeof words === 'string' ? words : null, preview: previewKey !== undefined && read[previewKey] === true };
}

/**
 * The caller of a write as the record names it: as it acts in the factory the request names, as its judgement and its handler are given it
 * (`callAsked`, objects/answer-bound.ts). No write names a run alone, so no run's factory is read.
 */
const callerRecorded = (endpoint: string, params: unknown, caller: ProposalCaller) =>
  callerActingIn(caller, grantRequestOf(endpoint, params, {}, null)?.request.factory ?? null);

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
    READS_BY_POST.includes(endpoint.name as ApiEndpointName) ||
    (endpoint.previewQuery && c.req.query('dryRun') === DRY_RUN_ALL)
  )
    return next();
  const received = Date.now();
  const { body, words, preview } = await bodyRead(endpoint, c.req.raw);
  if (preview) return next();
  const params = endpointParams(endpoint, path);
  await next();
  const exit = await c.var.runtime.runPromiseExit(
    auditRecorded({
      caller: c.var.presented === 'none' ? null : callerRecorded(endpoint.name, params, c.var.caller),
      received,
      path,
      verb: attributes.verb,
      endpoint: endpoint.name,
      resource: attributes.resource,
      subresource: attributes.subresource,
      params,
      body,
      words,
      code: c.res.status,
    }),
  );
  if (Exit.isFailure(exit) && !Cause.hasInterrupts(exit.cause))
    await c.var.runtime.runPromise(Effect.logWarning(`the write ${endpoint.name} was not recorded: ${Cause.pretty(exit.cause)}`));
};
