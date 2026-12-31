/**
 * What one act of binding a user to a role, or of taking it back, writes: `nemia bind` and the board's press at a gate that names a role
 * each decide by it, then write the RoleBinding whole through the api, which judges who may. Pure.
 */
import type { EndingSubject, RoleBindOf } from '../contracts/role-bind.contract.ts';

export type { BindWay } from '../contracts/role-bind.contract.ts';

/**
 * What the act does, from the binding named as the role is as it stands: the user joins its subjects, held until the end asked, or leaves
 * them; one it names with another end is named with the one asked, where they stand. Whoever else it names is kept as they stand and the
 * rest of the binding with them, and nothing is written where that is so already or where the binding of that name grants another role.
 * @param way Whether the user is bound (`on`) or taken back (`off`).
 * @param role The role's name, which the binding is named by too.
 * @param kind What a first binding names, a Role of the factory or a ClusterRole; one that stands keeps its own.
 * @param user The user's name.
 * @param standing What the binding of that name says now, null where there is none.
 * @param expiresAt When the hold asked ends, as an ISO 8601 time, null where it lasts until taken back; `off` reads nothing of it.
 */
export const roleBindOf: RoleBindOf = (way, role, kind, user, standing, expiresAt) => {
  if (standing !== null && standing.roleRef.name !== role) return { kind: 'another' };
  const from = standing ?? { roleRef: { kind, name: role }, subjects: [] };
  const named = from.subjects.some((subject) => subject.kind === 'User' && subject.name === user);
  if (way === 'off')
    return named
      ? { kind: 'write', spec: { ...from, subjects: from.subjects.filter((subject) => subject.kind !== 'User' || subject.name !== user) } }
      : { kind: 'unheld' };
  const asked: EndingSubject = expiresAt === null ? { kind: 'User', name: user } : { kind: 'User', name: user, expiresAt };
  if (!named) return { kind: 'write', spec: { ...from, subjects: [...from.subjects, asked] } };
  const until = expiresAt ?? undefined;
  return from.subjects.every((subject) => subject.kind !== 'User' || subject.name !== user || subject.expiresAt === until)
    ? { kind: 'held' }
    : {
        kind: 'write',
        spec: { ...from, subjects: from.subjects.map((subject) => (subject.kind === 'User' && subject.name === user ? asked : subject)) },
      };
};
