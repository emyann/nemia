/**
 * The users, as objects (`UsersGroup`, `GET /api/users`), as Kubernetes has them: no record of a user is kept, and a user is a name a
 * standing token signs in or a binding names. Each is listed with its standing tokens and the roles bound to it; read only where the
 * roles are (`ACCESS_RESOURCES`). Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { listQuery, objectErrors } from './api-errors.ts';
import { cardNameParams } from './api-params.ts';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { Table } from './table.ts';
import { UserRole } from './token.ts';

/** A standing token that signs a user in, as the user lists it: never the token, nor its digest. */
export const UserToken = Schema.Struct({
  name: Schema.String.annotate({ description: "The token's name: the device or the use it is for." }),
  createdAt: Schema.String.annotate({ description: 'When it was minted, as an ISO 8601 time.' }),
  expiresAt: Schema.optionalKey(
    Schema.String.annotate({ description: 'When it expires, as an ISO 8601 time; absent for a token that never does.' }),
  ),
  expired: Schema.Boolean.annotate({
    description: 'Whether it has expired: a request presenting it is refused. False for one that never does.',
  }),
}).annotate({ identifier: 'UserToken', description: 'A standing token that signs the user in.' });
export type UserToken = typeof UserToken.Type;

/** What is known of a user: the standing tokens that sign it in and the roles bound to it. */
export const UserStatus = Schema.Struct({
  tokens: Schema.Array(UserToken).annotate({ description: 'The standing tokens that sign the user in, by name.' }),
  roles: Schema.Array(UserRole).annotate({
    description:
      'The roles bound to the user, by the ClusterRoleBindings and RoleBindings that name it; for owner, the built-in admin and system:gates.',
  }),
}).annotate({ description: 'The standing tokens that sign the user in and the roles bound to it.' });
export type UserStatus = typeof UserStatus.Type;

/** A user, as an object, in no namespace. */
export const User = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('User').annotate({ description: 'What the object is: a User, a name a token signs in or a binding names.' }),
  metadata: ObjectMeta,
  status: UserStatus,
}).annotate({ identifier: 'User' });
export type User = typeof User.Type;

/** A page of the users. */
export const UserList = listOf('User', User).annotate({ identifier: 'UserList' });
export type UserList = typeof UserList.Type;

/** The users, which no namespace holds, listed and read by name. */
export class UsersGroup extends HttpApiGroup.make('users').add(
  HttpApiEndpoint.get('listAll', '/api/users', { query: listQuery, success: [UserList, Table], error: objectErrors }).annotate(
    OpenApi.Description,
    'Lists the users, each name a standing token signs in or a binding names, with its tokens and the roles bound to it, a page at a time. Answers a UserList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/users/:name', { params: cardNameParams, success: User, error: objectErrors }).annotate(
    OpenApi.Description,
    'Reads one user by its name: its standing tokens, never the token, and the roles bound to it. Answers the User.',
  ),
) {}
