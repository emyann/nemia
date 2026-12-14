/**
 * Who am I: `GET /api/selfsubjectreview`, in the shape of Kubernetes' SelfSubjectReview (`authentication.k8s.io/v1`), which answers the
 * name and groups the api knows the caller by. Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { InternalError } from './api-errors.ts';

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

/** The who-am-I read, open to every caller. */
export class AuthGroup extends HttpApiGroup.make('auth').add(
  HttpApiEndpoint.get('whoami', '/api/selfsubjectreview', { success: SelfSubjectReview, error: [InternalError] }).annotate(
    OpenApi.Description,
    "Answers who the api takes the caller to be: its name and groups, as Kubernetes' SelfSubjectReview does. A GET where Kubernetes creates one, since it writes nothing. Answers SelfSubjectReview.",
  ),
) {}
