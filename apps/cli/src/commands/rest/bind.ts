/**
 * A role handed to a user in a factory, or in every one, until an end where one is given, or taken back: `nemia bind <role> <user>
 * (--factory <factory> | --all-factories) [--expires <when> | --off]` (`rolebindings.put`, `clusterrolebindings.put`). The RoleBinding, or
 * for every factory the ClusterRoleBinding, named as the role is is read, what to write is decided by `objects`' `roleBindOf`, and it is
 * written whole; who may is the api's to judge.
 */
import { type Args, BIND_WORDS, expiresAtOf, roleBindOf, type RoleBindingSpec, type RoleSubject } from 'objects';
import { asked } from '../../objects.ts';
import { orNone } from '../../objects/kinds.ts';
import { Refused } from '../../refused.ts';
import { said, switchArg, textArg } from '../requests.ts';

/** Who a subject is, in a few words: a user by name, with when their hold ends, any other by its kind and name. */
const subjectSaid = (subject: RoleSubject) => {
  if (subject.kind === 'User') return `${subject.name}${subject.expiresAt === undefined ? '' : ` until ${subject.expiresAt}`}`;
  return `${subject.kind.toLowerCase()} ${subject.kind === 'Step' ? `${subject.workflow}.` : ''}${subject.name}`;
};

/**
 * What a first binding of `role` names: the factory's Role of that name, else the ClusterRole; a Role where there is neither, which the
 * api refuses, naming it.
 */
const kindOf = async (namespace: string, role: string) => {
  if (
    (await asked(
      BIND_WORDS.name,
      orNone((c) => c.roles.get({ params: { namespace, name: role } })),
    )) !== null
  )
    return 'Role';
  return (await asked(
    BIND_WORDS.name,
    orNone((c) => c.clusterroles.get({ params: { name: role } })),
  )) === null
    ? 'Role'
    : 'ClusterRole';
};

/** The RoleBinding of `namespace` named as `role` is: how it is read and written, and how it is said. */
const bindingIn = (namespace: string, role: string) => {
  const params = { namespace, name: role };
  return {
    read: () =>
      asked(
        BIND_WORDS.name,
        orNone((c) => c.rolebindings.get({ params })),
      ),
    first: () => kindOf(namespace, role),
    write: (payload: RoleBindingSpec) => asked(BIND_WORDS.name, (c) => c.rolebindings.put({ params, payload, query: {} })),
    where: namespace,
    called: `the RoleBinding ${role} of ${namespace}`,
    itself: `nemia get rolebindings ${role} -n ${namespace} -o yaml`,
    others: `read each with nemia get rolebindings -n ${namespace} -o yaml and nemia get clusterrolebindings -o yaml`,
  };
};

/** The ClusterRoleBinding named as `role` is, which grants the ClusterRole in every factory, in the same terms. */
const bindingOfAll = (role: string) => {
  const params = { name: role };
  return {
    read: () =>
      asked(
        BIND_WORDS.name,
        orNone((c) => c.clusterrolebindings.get({ params })),
      ),
    first: () => Promise.resolve('ClusterRole' as const),
    write: ({ roleRef, subjects }: RoleBindingSpec) =>
      asked(BIND_WORDS.name, (c) =>
        c.clusterrolebindings.put({
          params,
          payload: { roleRef: { kind: 'ClusterRole', name: roleRef.name }, subjects },
          query: {},
        }),
      ),
    where: 'every factory',
    called: `the ClusterRoleBinding ${role}`,
    itself: `nemia get clusterrolebindings ${role} -o yaml`,
    others: 'read each with nemia get clusterrolebindings -o yaml, and one of a factory with nemia get rolebindings -n <factory> -o yaml',
  };
};

/**
 * `nemia bind`'s runner: the role handed over or taken back, and who its binding names now, each until its end; a user it names already
 * until the end asked is said so, and nothing is written.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function bind(args: Args) {
  const role = textArg(args, 'role') ?? '';
  const user = textArg(args, 'user') ?? '';
  const way = switchArg(args, 'off') ? 'off' : 'on';
  const expiresAt = expiresAtOf(textArg(args, 'expires') ?? 'never', new Date()) ?? null;
  const binding = switchArg(args, 'allFactories') ? bindingOfAll(role) : bindingIn(textArg(args, 'factory') ?? '', role);
  const standing = (await binding.read())?.spec ?? null;
  const act = roleBindOf(way, role, standing?.roleRef.kind ?? (await binding.first()), user, standing, expiresAt);
  if (act.kind === 'another')
    throw new Refused(
      `${binding.called} grants another role, ${standing?.roleRef.name ?? ''}, so nothing was written: read it with ${binding.itself}, and move it to another name`,
    );
  if (act.kind === 'unheld')
    throw new Refused(
      `${binding.called} does not name ${user}, so nothing was written: another binding may give them ${role}: ${binding.others}`,
    );
  if (act.kind === 'held') {
    said([`${user} holds ${role} in ${binding.where} already: nothing was written`]);
    return 0;
  }
  const names = (await binding.write(act.spec)).spec.subjects.map(subjectSaid);
  const now = names.length === 0 ? 'nobody' : names.join(', ');
  said(
    way === 'on'
      ? [`${role} in ${binding.where} handed to ${user}; its binding names ${now}`]
      : [
          `${user} taken off ${binding.called}, which now names ${now}`,
          `another binding may still give ${user} ${role}: ${binding.others}`,
        ],
  );
  return 0;
}
