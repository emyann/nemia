/**
 * The record of the writes the api takes (`AuditGroup`, `GET /api/auditevents`), in the shape of Kubernetes' audit Event
 * (`audit.k8s.io/v1`): one entry for each request that writes, whoever made it. It leaves out Kubernetes' `stage` and `level` (one stage
 * is recorded, once the response is complete) and the request and response bodies (a pairing's claim carries a secret), and adds `actor`,
 * `endpoint`, `words` (those given with the write, the one text of a body it keeps), `takesBack` and `takeBack`. Plain Schemas of
 * JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { InternalError, Forbidden, Invalid } from './api-errors.ts';
import { UserInfo } from './auth.ts';
import { describedNumber, listOf } from './meta.ts';
import { Actor } from './token.ts';
import { AUDIT_OUTCOMES, RESOURCE_VERBS } from './words.ts';

/** The object a write was aimed at, as Kubernetes' ObjectReference says it, and the step it names where it names one. */
export const AuditObjectRef = Schema.Struct({
  resource: Schema.String.annotate({ description: 'The plural of what was written (runs, cards, tokens).' }),
  subresource: Schema.optionalKey(
    Schema.String.annotate({ description: 'What of it was written (retry, labels); absent for the object itself.' }),
  ),
  namespace: Schema.optionalKey(Schema.String.annotate({ description: 'The factory the object is in; absent for one no factory holds.' })),
  name: Schema.optionalKey(Schema.String.annotate({ description: 'The name of the object; absent for a write that names none.' })),
  step: Schema.optionalKey(
    Schema.String.annotate({
      description: "The step of the run the write names. Nemia's addition to Kubernetes' ObjectReference; absent where it names none.",
    }),
  ),
}).annotate({
  identifier: 'AuditObjectRef',
  description: 'What a write was aimed at: its resource, factory and name, and the step it names.',
});
export type AuditObjectRef = typeof AuditObjectRef.Type;

/** One recorded write. */
export const AuditEvent = Schema.Struct({
  auditID: Schema.String.annotate({ description: 'A unique id for the entry, made for each request.' }),
  requestReceivedTimestamp: Schema.String.annotate({ description: 'When the request reached the api, as an ISO 8601 time.' }),
  stageTimestamp: Schema.String.annotate({ description: 'When the response was complete and the entry made, as an ISO 8601 time.' }),
  requestURI: Schema.String.annotate({ description: "The request's path, its query left off." }),
  verb: Schema.Literals(RESOURCE_VERBS).annotate({
    description: "The write's verb, as Kubernetes names it: create, update, patch or delete.",
  }),
  endpoint: Schema.String.annotate({ description: "The endpoint of the api that served it, as <group>.<endpoint>. Nemia's addition." }),
  user: UserInfo,
  actor: Schema.optionalKey(Actor),
  objectRef: Schema.optionalKey(
    AuditObjectRef.annotate({ description: 'What the write was aimed at; absent for a request that names nothing.' }),
  ),
  responseStatus: Schema.Struct({
    code: describedNumber("The response's HTTP status."),
    status: Schema.Literals(AUDIT_OUTCOMES).annotate({ description: 'Success for a 2xx answer, Failure for any other.' }),
  }).annotate({ description: 'How the request was answered.' }),
  words: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "The words given with the write (why a pause, what an approval or a retry says), on one line, cut at 300 characters. Nemia's addition; absent where none were given, or for a write that takes none. Nothing else of the request's body is kept.",
    }),
  ),
  takesBack: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        "True for a write that itself takes an earlier one back (a retry, an approval or a merge of the base sent with off). Nemia's addition; absent for any other.",
    }),
  ),
  takeBack: Schema.optionalKey(
    Schema.Struct({
      command: Schema.String.annotate({ description: 'The command that takes the write back, as nemia retry <run> <step> --off.' }),
    }).annotate({ description: "How to take the write back, where it can be. Nemia's addition; absent for a write with no take-back." }),
  ),
}).annotate({
  identifier: 'AuditEvent',
  description:
    "One request that wrote, as the api recorded it: who made it, when, the endpoint and verb, what it was aimed at and how it was answered, in the shape of Kubernetes' audit Event.",
});
export type AuditEvent = typeof AuditEvent.Type;

/** A page of the record, newest first. */
export const AuditEventList = listOf('AuditEvent', AuditEvent);
export type AuditEventList = typeof AuditEventList.Type;

/** The record's read: the owner's alone, by who wrote and since when. */
export class AuditGroup extends HttpApiGroup.make('audit').add(
  HttpApiEndpoint.get('list', '/api/auditevents', {
    query: {
      limit: Schema.optionalKey(Schema.String.annotate({ description: 'The most entries a page holds, a whole number from 1.' })),
      continue: Schema.optionalKey(
        Schema.String.annotate({ description: 'The token the page before answered, to read the page after it; absent, the first page.' }),
      ),
      user: Schema.optionalKey(
        Schema.String.annotate({ description: "Keeps one user's writes, by the username; absent, every caller's." }),
      ),
      since: Schema.optionalKey(
        Schema.String.annotate({ description: 'Keeps the writes made at or after this ISO 8601 time; absent, every write kept.' }),
      ),
    },
    success: AuditEventList,
    error: [Invalid, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    'Lists the writes the api recorded, newest first, a page at a time, by who made them and since when. Answers an AuditEventList. Reads are never recorded; the record is kept 30 days.',
  ),
) {}
