/**
 * The record of the writes the api takes (`AuditGroup`, `GET /api/auditevents`), in the shape of Kubernetes' audit Event
 * (`audit.k8s.io/v1`): one entry for each request that writes, whoever made it. It leaves out Kubernetes' `stage` and `level` (one stage
 * is recorded, once the response is complete) and the request and response bodies (a pairing's claim carries a secret), and adds `actor`,
 * `endpoint`, `words` (those given with the write, the one text of a body it keeps), `takesBack` and `takeBack`. Plain Schemas of
 * JSON. Pure.
 *
 * Beside the writes the list holds the edits of a factory's files made outside Nemia (`OutsideEdit`): no request made them, so they have
 * no user, endpoint or status, and say when they were noticed.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { InternalError, Forbidden, Invalid } from './api-errors.ts';
import { UserInfo } from './auth.ts';
import { describedNumber, listOf } from './meta.ts';
import { Actor } from './token.ts';
import { AUDIT_OUTCOMES, FILE_CHANGES, RESOURCE_VERBS } from './words.ts';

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

/** One file an edit made outside Nemia changed. */
export const OutsideEditFile = Schema.Struct({
  path: Schema.String.annotate({ description: "The file's path in the factory's folder of the store, with /." }),
  change: Schema.Literals(FILE_CHANGES).annotate({ description: 'What happened to the file: added, changed or removed.' }),
  added: Schema.optionalKey(describedNumber('How many lines were added; absent where no diff was made.')),
  removed: Schema.optionalKey(describedNumber('How many lines were removed; absent where no diff was made.')),
  diff: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'What changed, as a unified diff with no file header; absent for a file that is no text or is too large, and past the first 20 files of an edit.',
    }),
  ),
  cut: Schema.optionalKey(Schema.Boolean.annotate({ description: 'True where the diff was longer than 200 lines and is cut there.' })),
}).annotate({
  identifier: 'OutsideEditFile',
  description: 'One file changed outside Nemia: what happened to it, and what changed in it where it is text.',
});
export type OutsideEditFile = typeof OutsideEditFile.Type;

/** An edit of a factory's definition made outside Nemia, noticed after the fact. */
export const OutsideEdit = Schema.Struct({
  auditID: Schema.String.annotate({ description: 'A unique id for the entry.' }),
  noticedTimestamp: Schema.String.annotate({
    description: 'When the change was noticed, as an ISO 8601 time; it was made some time before.',
  }),
  origin: Schema.Literal('outside').annotate({
    description: 'Always outside: the files were changed by something else than Nemia, which cannot say who.',
  }),
  objectRef: AuditObjectRef,
  files: Schema.Array(OutsideEditFile).annotate({ description: "The definition's files that changed, by path." }),
}).annotate({
  identifier: 'OutsideEdit',
  description:
    "A change of a factory's definition made outside Nemia, by an editor, a script or another program: which definition, when it was noticed and what changed. It names nobody, since nothing says who made it.",
});
export type OutsideEdit = typeof OutsideEdit.Type;

/** One item of the record: a write the api took, or an edit made outside Nemia. */
export const AuditEntry = Schema.Union([AuditEvent, OutsideEdit]).annotate({
  identifier: 'AuditEntry',
  description: 'One entry of the audit log: a request that wrote, or a change of a factory’s files made outside Nemia.',
});
export type AuditEntry = typeof AuditEntry.Type;

/**
 * Whether an entry is an edit made outside Nemia, not a write the api took.
 * @param entry The entry of the record.
 */
export const isOutsideEdit = (entry: AuditEntry): entry is OutsideEdit => 'origin' in entry;

/**
 * When an entry is dated, as an ISO 8601 time: when the request arrived, or when the edit was noticed.
 * @param entry The entry of the record.
 */
export const auditAt = (entry: AuditEntry) => (isOutsideEdit(entry) ? entry.noticedTimestamp : entry.requestReceivedTimestamp);

/** A page of the record, newest first. */
export const AuditEventList = listOf('AuditEvent', AuditEntry);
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
        Schema.String.annotate({
          description:
            "Keeps one user's writes, by the username, and leaves out the edits made outside Nemia, which name nobody; absent, every entry.",
        }),
      ),
      since: Schema.optionalKey(
        Schema.String.annotate({ description: 'Keeps the entries dated at or after this ISO 8601 time; absent, every entry kept.' }),
      ),
    },
    success: AuditEventList,
    error: [Invalid, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    "Lists the writes the api recorded and the changes of a factory's files made outside Nemia, newest first, a page at a time, by who made them and since when; a read that names a user leaves out the changes made outside. Answers an AuditEventList. Reads are never recorded; the record is kept 30 days.",
  ),
) {}
