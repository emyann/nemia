/**
 * A role handed to a user in a factory, until an end where one is given, or taken back: `nemia bind <role> <user> --factory <factory>
 * [--expires <when> | --off]` (`rolebindings.put`). The RoleBinding named as the role is is read, what to write is decided by
 * `objects`' `roleBindOf`, and it is written whole; who may is the api's to judge.
 */
import { type Args, BIND_WORDS, expiresAtOf, roleBindOf, type RoleSubject } from 'objects';
import { asked } from '../../objects.ts';
import { orNone } from '../../objects/kinds.ts';
import { Refused } from '../../refused.ts';
import { said, switchArg, textArg } from '../requests.ts';

/** Who a subject is, in a few words: a user by name, with when their hold ends, any other by its kind and name. */
const subjectSaid = (subject: RoleSubject) => {
  if (subject.kind === 'User') return `${subject.name}${subject.expiresAt === undefined ? '' : ` until ${subject.expiresAt}`}`;
  return `${subject.kind.toLowerCase()} ${subject.kind === 'Step' ? `${subject.workflow}.` : ''}${subject.name}`;
};

/** The commands that read every binding that may give a user a role in `namespace`. */
const othersRead = (namespace: string) =>
  `read each with nemia get rolebindings -n ${namespace} -o yaml and nemia get clusterrolebindings -o yaml`;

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

/**
 * `nemia bind`'s runner: the role handed over or taken back, and who its binding names now, each until its end; a user it names already
 * until the end asked is said so, and nothing is written.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function bind(args: Args) {
  const namespace = textArg(args, 'factory') ?? '';
  const role = textArg(args, 'role') ?? '';
  const user = textArg(args, 'user') ?? '';
  const way = switchArg(args, 'off') ? 'off' : 'on';
  const expiresAt = expiresAtOf(textArg(args, 'expires') ?? 'never', new Date()) ?? null;
  const params = { namespace, name: role };
  const standing = await asked(
    BIND_WORDS.name,
    orNone((c) => c.rolebindings.get({ params })),
  );
  const act = roleBindOf(
    way,
    role,
    standing === null ? await kindOf(namespace, role) : standing.spec.roleRef.kind,
    user,
    standing?.spec ?? null,
    expiresAt,
  );
  if (act.kind === 'another')
    throw new Refused(
      `the RoleBinding ${role} of ${namespace} grants another role, ${standing?.spec.roleRef.name ?? ''}, so nothing was written: read it with nemia get rolebindings ${role} -n ${namespace} -o yaml, and move it to another name`,
    );
  if (act.kind === 'unheld')
    throw new Refused(
      `the RoleBinding ${role} of ${namespace} does not name ${user}, so nothing was written: another binding may give them ${role}: ${othersRead(namespace)}`,
    );
  if (act.kind === 'held') {
    said([`${user} holds ${role} in ${namespace} already: nothing was written`]);
    return 0;
  }
  const written = await asked(BIND_WORDS.name, (c) => c.rolebindings.put({ params, payload: act.spec, query: {} }));
  const names = written.spec.subjects.map(subjectSaid);
  const now = names.length === 0 ? 'nobody' : names.join(', ');
  said(
    way === 'on'
      ? [`${role} in ${namespace} handed to ${user}; its binding names ${now}`]
      : [
          `${user} taken off the RoleBinding ${role} of ${namespace}, which now names ${now}`,
          `another binding may still give ${user} ${role}: ${othersRead(namespace)}`,
        ],
  );
  return 0;
}
