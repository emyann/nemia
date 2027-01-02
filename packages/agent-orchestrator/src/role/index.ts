/** The face of `role/`: the roles' judgement of a request, and the access a template carries, re-exported by name. */
export { gateAnswerOf, gateHoldersOf, gateReachOf, subjectSaid } from './gate-role.ts';
export { grantOf, grantedSomewhere } from './grant.ts';
export type { GrantAnswer, GrantCaller, GrantReach, GrantRequest } from './grant.ts';
export type { AccessDocument } from './applied.ts';
export { adminAlone, builtinClusterRoleBindings, builtinClusterRoles } from './builtin.ts';
export type { KeptRole } from './builtin.ts';
export { endsWritten } from './ends-given.ts';
export { escalationOf } from './escalation.ts';
export type { GrantedRules } from './escalation.ts';
export type { CallMode, CallModes, CallVerdict } from './verdict.ts';
