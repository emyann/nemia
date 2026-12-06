/**
 * The bindings that name an agent (`bindingsNaming`): each RoleBinding of every factory and each ClusterRoleBinding with a subject of
 * kind Agent under its name, read through the Role door, the roles' one door. It is how Nemia is bound: a binding in a factory she works
 * in, as any agent's, so no binding is a factory left alone.
 */
import { Effect } from 'effect';
import { RoleDoor } from './role.store.ts';

/** A binding that names an agent: the factory it is in (null for a ClusterRoleBinding), its name, the role it gives and when it was made. */
export type NamingBinding = {
  readonly factory: string | null;
  readonly name: string;
  readonly role: string;
  readonly since: string;
};

/**
 * Every binding that names the agent `agent`, the factory's first, in order of the factory and the name.
 * @param agent The agent's name.
 */
export const bindingsNaming = (agent: string) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const names = (subjects: readonly { readonly kind: string; readonly name: string }[]) =>
      subjects.some((subject) => subject.kind === 'Agent' && subject.name === agent);
    const factory = (yield* door.bindings.every()).filter((one) => names(one.spec.subjects));
    const store = (yield* door.clusterBindings.every()).filter((one) => names(one.spec.subjects));
    return [...factory, ...store]
      .map(
        (one) =>
          ({ factory: one.namespace, name: one.name, role: one.spec.roleRef.name, since: one.since }) satisfies NamingBinding,
      )
      .sort((a, b) => (a.factory ?? '').localeCompare(b.factory ?? '') || a.name.localeCompare(b.name));
  });
