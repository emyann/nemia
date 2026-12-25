/**
 * What one act of binding a user to a role, or of taking it back, writes: `nemia bind` and the board's press at a gate that names a role
 * each decide by it, then write the RoleBinding whole through the api, which judges who may. Pure.
 */
import type { RoleBindOf } from '../contracts/role-bind.contract.ts';

export type { BindWay, RoleBind } from '../contracts/role-bind.contract.ts';

/**
 * What the act does, from the binding named as the role is as it stands: the user joins its subjects or leaves them, whoever else it
 * names kept, and nothing is written where that is so already or where the binding of that name grants another role.
 * @param way Whether the user is bound (`on`) or taken back (`off`).
 * @param role The role's name, which the binding is named by too.
 * @param kind What a first binding names, a Role of the factory or a ClusterRole; one that stands keeps its own.
 * @param user The user's name.
 * @param standing What the binding of that name says now, null where there is none.
 */
export const roleBindOf: RoleBindOf = (way, role, kind, user, standing) => {
  if (standing !== null && standing.roleRef.name !== role) return { kind: 'another' };
  const subjects = standing === null ? [] : standing.subjects;
  const named = subjects.some((subject) => subject.kind === 'User' && subject.name === user);
  const roleRef = standing === null ? { kind, name: role } : standing.roleRef;
  if (way === 'on')
    return named ? { kind: 'held' } : { kind: 'write', spec: { roleRef, subjects: [...subjects, { kind: 'User', name: user }] } };
  return named
    ? { kind: 'write', spec: { roleRef, subjects: subjects.filter((subject) => subject.kind !== 'User' || subject.name !== user) } }
    : { kind: 'unheld' };
};
