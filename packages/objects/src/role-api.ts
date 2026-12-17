/**
 * The four groups of access control (`RolesGroup`, `ClusterRolesGroup`, `RoleBindingsGroup`, `ClusterRoleBindingsGroup`), added to the one
 * `Api` (`api.ts`): a factory's Roles and RoleBindings in its namespace, the ClusterRoles and ClusterRoleBindings store-wide, each listed,
 * read, written whole and removed. Reads are open to any caller; writes are the person's alone.
 */
import { Schema } from 'effect';
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import { Conflict, dryRunQuery, InternalError, Forbidden, Invalid, listQuery, NotFound, Unauthorized } from './api-errors.ts';
import { cardParams, namespaceParams } from './api-params.ts';
import {
  ClusterRole,
  ClusterRoleBinding,
  ClusterRoleBindingList,
  ClusterRoleBindingSpec,
  ClusterRoleList,
  Role,
  RoleBinding,
  RoleBindingList,
  RoleBindingSpec,
  RoleList,
  RoleSpec,
} from './role.ts';
import { Table } from './table.ts';

/** A store-wide role or binding, by its name. */
const libraryParams = { name: Schema.String.annotate({ description: "The object's name, unique store-wide for its kind." }) };

/** What the four groups refuse with. */
const roleErrors = [NotFound, Conflict, Invalid, Forbidden, Unauthorized, InternalError];

const RoleObject = Role.annotate({ identifier: 'Role' });
const RoleListObject = RoleList.annotate({ identifier: 'RoleList' });
const ClusterRoleObject = ClusterRole.annotate({ identifier: 'ClusterRole' });
const ClusterRoleListObject = ClusterRoleList.annotate({ identifier: 'ClusterRoleList' });
const RoleBindingObject = RoleBinding.annotate({ identifier: 'RoleBinding' });
const RoleBindingListObject = RoleBindingList.annotate({ identifier: 'RoleBindingList' });
const ClusterRoleBindingObject = ClusterRoleBinding.annotate({ identifier: 'ClusterRoleBinding' });
const ClusterRoleBindingListObject = ClusterRoleBindingList.annotate({ identifier: 'ClusterRoleBindingList' });

/** A factory's roles, in its namespace: listed, read, written whole and removed, the writes by the person alone. */
export class RolesGroup extends HttpApiGroup.make('roles').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/roles', {
    params: namespaceParams,
    query: listQuery,
    success: [RoleListObject, Table],
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's roles in its namespace, a page at a time, read by anyone. Answers a RoleList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/roles/:name', {
    params: cardParams,
    success: RoleObject,
    error: roleErrors,
  }).annotate(OpenApi.Description, "Reads one of a factory's roles by its name: the rules it grants. Answers the Role."),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/roles/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: RoleSpec,
    success: RoleObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a factory's role whole, by the person alone; an agent's session is Forbidden. Answers the Role as it is now. With ?dryRun=All every check runs and nothing is written: the answer is the Role as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/roles/:name', {
    params: cardParams,
    success: RoleObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a factory's role, by the person alone; an agent's session is Forbidden whether or not one is there. Answers the Role it removed.",
  ),
) {}

/** The store-wide roles, which no namespace holds, with Nemia's built-in view, edit and admin among them, read-only. */
export class ClusterRolesGroup extends HttpApiGroup.make('clusterroles').add(
  HttpApiEndpoint.get('listAll', '/api/clusterroles', {
    query: listQuery,
    success: [ClusterRoleListObject, Table],
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Lists the store-wide roles, by name with Nemia's built-in view, edit and admin among them, a page at a time, read by anyone. Answers a ClusterRoleList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/clusterroles/:name', { params: libraryParams, success: ClusterRoleObject, error: roleErrors }).annotate(
    OpenApi.Description,
    'Reads one store-wide role by its name: the rules it grants and where it comes from. Answers the ClusterRole.',
  ),
  HttpApiEndpoint.put('put', '/api/clusterroles/:name', {
    params: libraryParams,
    query: { dryRun: dryRunQuery },
    payload: RoleSpec,
    success: ClusterRoleObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a store-wide role whole, by the person alone; an agent's session is Forbidden, and the built-in view, edit and admin are refused. Answers the ClusterRole as it is now. With ?dryRun=All every check runs and nothing is written: the answer is the ClusterRole as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('delete', '/api/clusterroles/:name', {
    params: libraryParams,
    success: ClusterRoleObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a store-wide role, by the person alone; an agent's session is Forbidden, and the built-in view, edit and admin are refused. Answers the ClusterRole it removed.",
  ),
) {}

/** A factory's role bindings, in its namespace: listed, read, written whole and removed, the writes by the person alone. */
export class RoleBindingsGroup extends HttpApiGroup.make('rolebindings').add(
  HttpApiEndpoint.get('list', '/api/namespaces/:namespace/rolebindings', {
    params: namespaceParams,
    query: listQuery,
    success: [RoleBindingListObject, Table],
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Lists a factory's role bindings in its namespace, a page at a time, read by anyone. Answers a RoleBindingList, or the same page as a Table where the request asks for one.",
  ),
  HttpApiEndpoint.get('get', '/api/namespaces/:namespace/rolebindings/:name', {
    params: cardParams,
    success: RoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Reads one of a factory's role bindings by its name: the role it grants and to whom. Answers the RoleBinding.",
  ),
  HttpApiEndpoint.put('put', '/api/namespaces/:namespace/rolebindings/:name', {
    params: cardParams,
    query: { dryRun: dryRunQuery },
    payload: RoleBindingSpec,
    success: RoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a factory's role binding whole, by the person alone; an agent's session is Forbidden. Answers the RoleBinding as it is now. With ?dryRun=All every check runs and nothing is written: the answer is the RoleBinding as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('delete', '/api/namespaces/:namespace/rolebindings/:name', {
    params: cardParams,
    success: RoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a factory's role binding, by the person alone; an agent's session is Forbidden whether or not one is there. Answers the RoleBinding it removed.",
  ),
) {}

/** The store-wide role bindings, which no namespace holds: listed, read, written whole and removed, the writes by the person alone. */
export class ClusterRoleBindingsGroup extends HttpApiGroup.make('clusterrolebindings').add(
  HttpApiEndpoint.get('listAll', '/api/clusterrolebindings', {
    query: listQuery,
    success: [ClusterRoleBindingListObject, Table],
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    'Lists the store-wide role bindings, a page at a time, read by anyone. Answers a ClusterRoleBindingList, or the same page as a Table where the request asks for one.',
  ),
  HttpApiEndpoint.get('get', '/api/clusterrolebindings/:name', {
    params: libraryParams,
    success: ClusterRoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    'Reads one store-wide role binding by its name: the ClusterRole it grants and to whom. Answers the ClusterRoleBinding.',
  ),
  HttpApiEndpoint.put('put', '/api/clusterrolebindings/:name', {
    params: libraryParams,
    query: { dryRun: dryRunQuery },
    payload: ClusterRoleBindingSpec,
    success: ClusterRoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Writes a store-wide role binding whole, by the person alone; an agent's session is Forbidden. Answers the ClusterRoleBinding as it is now. With ?dryRun=All every check runs and nothing is written: the answer is the ClusterRoleBinding as it would read, or the same refusal.",
  ),
  HttpApiEndpoint.delete('delete', '/api/clusterrolebindings/:name', {
    params: libraryParams,
    success: ClusterRoleBindingObject,
    error: roleErrors,
  }).annotate(
    OpenApi.Description,
    "Removes a store-wide role binding, by the person alone; an agent's session is Forbidden whether or not one is there. Answers the ClusterRoleBinding it removed.",
  ),
) {}
