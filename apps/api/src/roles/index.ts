/**
 * A factory's and the store's access control, served through `objects`' Api: the handlers of each group (`roles.ts`, `bindings.ts`,
 * `ungranted.ts`).
 */
export { clusterRolesHandlers, rolesHandlers } from './roles.ts';
export { ungrantedCallsHandlers } from './ungranted.ts';
export { clusterRoleBindingsHandlers, roleBindingsHandlers } from './bindings.ts';
