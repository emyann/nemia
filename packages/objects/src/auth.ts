/**
 * Who am I, and may I: `GET /api/selfsubjectreview`, in the shape of Kubernetes' SelfSubjectReview (`authentication.k8s.io/v1`), which
 * answers the name and groups the api knows the caller by; and `POST /api/selfsubjectaccessreviews`, after its SelfSubjectAccessReview
 * (`authorization.k8s.io/v1`), which answers whether the caller may do each call it names and which roles would allow it. It departs from
 * Kubernetes in what a role here has not (no group, version, `*` or non-resource path, and no `denied`, since rules only add), in taking
 * several calls at once, and in naming the roles and the caller. Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { BadRequest, InternalError, Invalid } from './api-errors.ts';
import { RoleRef } from './role.ts';
import { ACCESS_REASONS, RESOURCE_VERBS } from './words.ts';

/** The user a request is known as: its name, and its groups. */
export const UserInfo = Schema.Struct({
  username: Schema.String.annotate({ description: "The caller's name: the user a standing token signs in, or the session's own name." }),
  groups: Schema.Array(Schema.String).annotate({ description: 'The groups the caller is in; every caller is in system:authenticated.' }),
}).annotate({ identifier: 'UserInfo', description: 'The name and groups a request is known by.' });
export type UserInfo = typeof UserInfo.Type;

/** What `GET /api/selfsubjectreview` answers: the caller's name and groups. */
export const SelfSubjectReview = Schema.Struct({
  apiVersion: Schema.Literal('nemia/v1').annotate({ description: 'The version of the object.' }),
  kind: Schema.Literal('SelfSubjectReview').annotate({ description: 'What the object is: a SelfSubjectReview.' }),
  status: Schema.Struct({ userInfo: UserInfo }).annotate({ description: 'What the api knows of the caller.' }),
}).annotate({ identifier: 'SelfSubjectReview', description: 'Who the api takes the caller to be, as Kubernetes answers it.' });
export type SelfSubjectReview = typeof SelfSubjectReview.Type;

/** One call asked about, in the words a role rule names it, as Kubernetes' ResourceAttributes. */
export const ResourceAttributes = Schema.Struct({
  verb: Schema.Literals(RESOURCE_VERBS).annotate({ description: 'What the call does, as a role rule names it: get, list, create.' }),
  resource: Schema.String.annotate({ description: 'What it does it to, as a role rule names it: runs, cards, gates.' }),
  subresource: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The part of the resource it reaches, as approve of runs/approve; absent for the resource itself.',
    }),
  ),
  name: Schema.optionalKey(
    Schema.String.annotate({ description: 'The name of the object it reaches; absent for a list, a create or any name.' }),
  ),
  namespace: Schema.optionalKey(
    Schema.String.annotate({ description: 'The factory it acts in; absent for every factory. Read only where the call takes one.' }),
  ),
}).annotate({ identifier: 'ResourceAttributes', description: 'One call asked about, in the words a role rule names it.' });
export type ResourceAttributes = typeof ResourceAttributes.Type;

/** The most calls one review asks about. */
export const REVIEWED_MOST = 50;

/** What a SelfSubjectAccessReview asks: the calls, in the order they are answered. */
export const SelfSubjectAccessReviewSpec = Schema.Struct({
  resourceAttributes: Schema.Array(ResourceAttributes).annotate({
    description: `The calls asked about, at most ${REVIEWED_MOST}; none answers only who the caller is.`,
  }),
}).annotate({ identifier: 'SelfSubjectAccessReviewSpec', description: 'What is asked: the calls the caller would make.' });
export type SelfSubjectAccessReviewSpec = typeof SelfSubjectAccessReviewSpec.Type;

/** Whether the caller may do one call, why, and the roles that would allow it. */
export const AccessDecision = Schema.Struct({
  allowed: Schema.Boolean.annotate({ description: 'Whether the call would be let through by the roles and the access modes.' }),
  reason: Schema.Literals(ACCESS_REASONS).annotate({
    description:
      'Why: RoleGrants, a role bound to the caller grants it; or none does and FactoryRecords, the factory only records such a call; NoRole, a user is held to its roles; PersonKeeps, the person keeps the call; OutsideFactory, a session writes into another factory than its own; FactoryRefuses, a factory refuses such a call. Unread, the roles or an access mode could not be read.',
  }),
  roles: Schema.Array(RoleRef).annotate({
    description: 'The roles that would allow a call that is not allowed, as far as the caller may see them; empty for one that is.',
  }),
  incomplete: Schema.Boolean.annotate({
    description: 'Whether roles leaves some out: one that would allow the call is hidden from the caller, or the roles could not be read.',
  }),
  evaluationError: Schema.optionalKey(Schema.String.annotate({ description: 'What could not be read; absent where everything was.' })),
}).annotate({ identifier: 'AccessDecision', description: 'Whether the caller may do one call, why, and the roles that would allow it.' });
export type AccessDecision = typeof AccessDecision.Type;

/** What `POST /api/selfsubjectaccessreviews` answers: what was asked, who asked, and a decision for each call. */
export const SelfSubjectAccessReview = Schema.Struct({
  apiVersion: Schema.Literal('nemia/v1').annotate({ description: 'The version of the object.' }),
  kind: Schema.Literal('SelfSubjectAccessReview').annotate({ description: 'What the object is: a SelfSubjectAccessReview.' }),
  spec: SelfSubjectAccessReviewSpec,
  status: Schema.Struct({
    userInfo: UserInfo,
    decisions: Schema.Array(AccessDecision).annotate({ description: 'One decision for each call asked about, in the order asked.' }),
  }).annotate({ description: 'Who the answers are for, and the answers.' }),
}).annotate({
  identifier: 'SelfSubjectAccessReview',
  description: 'Whether the caller may do each call it asks about, after the object of that name of Kubernetes.',
});
export type SelfSubjectAccessReview = typeof SelfSubjectAccessReview.Type;

/** The reads of a caller about itself, open to every caller: who it is, and what it may do. */
export class AuthGroup extends HttpApiGroup.make('auth').add(
  HttpApiEndpoint.get('whoami', '/api/selfsubjectreview', { success: SelfSubjectReview, error: [InternalError] }).annotate(
    OpenApi.Description,
    "Answers who the api takes the caller to be: its name and groups, as Kubernetes' SelfSubjectReview does. A GET where Kubernetes creates one, since it writes nothing. Answers SelfSubjectReview.",
  ),
  HttpApiEndpoint.post('canI', '/api/selfsubjectaccessreviews', {
    payload: Schema.Struct({ spec: SelfSubjectAccessReviewSpec }),
    success: SelfSubjectAccessReview,
    error: [BadRequest, Invalid, InternalError],
  }).annotate(
    OpenApi.Description,
    'Answers whether the caller may do each call it names, and where it may not, the roles that would allow it, and who the caller is. It keeps nothing. It covers the roles, the access modes, the calls the person keeps and a session writing outside its factory; the call itself stays the authority, since it can still refuse for its own reasons. The query and body of a call are not asked about, so a dry run is answered as the write it stands for. An answer at a gate that names a role needs two calls allowed: create runs/approve on the run, and create gates/answer with the name of that role. Answers SelfSubjectAccessReview.',
  ),
) {}
