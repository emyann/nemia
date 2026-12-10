/**
 * The calls no role granted, as objects (`UngrantedCallsGroup`, `GET /api/ungrantedcalls`): each distinct call of a caller, counted,
 * the backlog the Roles page offers a grant from. A list of them is read only where the roles are (`ACCESS_RESOURCES`). Plain Schemas of
 * JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { listQuery, objectErrors } from './api-errors.ts';
import { cardParams, cardNameParams, namespaceParams } from './api-params.ts';
import { API_VERSION, ObjectMeta, describedNumber, listOf } from './meta.ts';
import { Table } from './table.ts';
import { RESOURCE_VERBS } from './words.ts';

/** A text that may be absent from the record it is read from: null. */
const OrNull = <S extends Schema.Top>(s: S, description: string) => Schema.NullOr(s).annotate({ description });

/** One kind of call no role granted, counted: who made it, where, and what it asked, with how many times. */
export const UngrantedRow = Schema.Struct({
  subject: Schema.Struct({
    kind: Schema.Literals(['Agent', 'Step', 'Program']).annotate({ description: "What the caller's token was minted for." }),
    name: Schema.String.annotate({ description: 'The name of the agent, step or program.' }),
  }).annotate({ description: 'Who made the call.' }),
  factory: OrNull(Schema.String, 'The factory the caller acted in; null where it acted in none.'),
  workflow: OrNull(Schema.String, 'The workflow of the run the caller was in; null where it was in none.'),
  step: OrNull(Schema.String, 'The step of the run the caller was in; null where it was in none.'),
  request: Schema.Struct({
    verb: Schema.Literals(RESOURCE_VERBS).annotate({ description: 'The verb the request asked.' }),
    resource: Schema.String.annotate({ description: 'The resource the request reached, as a rule names it: a plural.' }),
    subresource: OrNull(Schema.String, 'The sub-resource it reached; null where none.'),
    factory: OrNull(Schema.String, 'The factory the request reached; null where it reached none.'),
    command: OrNull(Schema.String, "The command the endpoint serves, in the person's words; null where none."),
  }).annotate({ description: 'The request, in the words a role rule names it.' }),
  count: describedNumber('How many distinct calls of it were recorded.'),
}).annotate({ description: 'One kind of call no role granted, counted.' });
export type UngrantedRow = typeof UngrantedRow.Type;

/** What is known of a call no role granted: the row's fields, and when it was last made. */
export const UngrantedCallStatus = Schema.Struct({
  ...UngrantedRow.fields,
  lastAt: Schema.String.annotate({ description: 'When the call was last made, as an ISO 8601 time.' }),
}).annotate({ description: 'The call, counted, and when it was last made.' });
export type UngrantedCallStatus = typeof UngrantedCallStatus.Type;

/** A call no role granted, as an object: in the namespace of the factory its request reached, none where it reached none. */
export const UngrantedCall = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('UngrantedCall').annotate({
    description: 'What the object is: an UngrantedCall, one kind of call no role granted, counted.',
  }),
  metadata: ObjectMeta,
  status: UngrantedCallStatus,
}).annotate({ identifier: 'UngrantedCall' });
export type UngrantedCall = typeof UngrantedCall.Type;

/** A page of the calls no role granted. */
export const UngrantedCallList = listOf('UngrantedCall', UngrantedCall).annotate({ identifier: 'UngrantedCallList' });
export type UngrantedCallList = typeof UngrantedCallList.Type;

/** The calls no role granted: all of them, or a namespace's, those whose request reached its factory; and one by its name. */
export class UngrantedCallsGroup extends HttpApiGroup.make('ungrantedcalls').add(
  HttpApiEndpoint.get('listAll', '/api/ungrantedcalls', {
    query: listQuery,
    success: [UngrantedCallList, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the calls no role granted, each distinct call of a caller counted, a page at a time. Answers an UngrantedCallList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/ungrantedcalls', {
    params: namespaceParams,
    query: listQuery,
    success: [UngrantedCallList, Table],
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the calls no role granted whose request reached the factory the namespace names, a page at a time. Answers an UngrantedCallList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('getAll', '/api/ungrantedcalls/:name', {
    params: cardNameParams,
    success: UngrantedCall,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one call no role granted by the name the list gave it: who made it, what it asked and how many times. Answers the UngrantedCall.',
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/ungrantedcalls/:name', {
    params: cardParams,
    success: UngrantedCall,
    error: objectErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one call no role granted, whose request reached the factory the namespace names, by the name the list gave it. Answers the UngrantedCall.',
  ),
) {}
