/** The face of `role/`: the roles' judgement of a request, and the access a template carries, re-exported by name. */
export { grantOf } from './grant.ts';
export type { GrantAnswer, GrantCaller, GrantRequest } from './grant.ts';
export type { AccessDocument } from './applied.ts';
export { builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
export { bindingsNaming, type NamingBinding } from './bound.verb.ts';
export { callVerdictOf } from './verdict.ts';
export type { CallMode, CallModes, CallVerdict } from './verdict.ts';
