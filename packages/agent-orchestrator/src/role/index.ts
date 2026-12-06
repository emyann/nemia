/** The face of `role/`: the roles' judgement of a request, and the access a template carries, re-exported by name. */
export { grantOf, grantedSomewhere } from './grant.ts';
export type { GrantAnswer, GrantCaller, GrantReach, GrantRequest } from './grant.ts';
export type { AccessDocument } from './applied.ts';
export { adminAlone, builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
export { escalationOf } from './escalation.ts';
export type { GrantedRules } from './escalation.ts';
export { callVerdictOf } from './verdict.ts';
export type { CallMode, CallModes, CallVerdict } from './verdict.ts';
