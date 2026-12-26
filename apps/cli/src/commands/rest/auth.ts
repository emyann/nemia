/**
 * Who you are, and what you may do: `nemia auth whoami` (`auth.whoami`), the name and groups the api knows the token the command sends by,
 * printed as `kubectl auth whoami` prints them; and `nemia auth can-i` (`auth.canI`), whether that caller may do a call, answered by the
 * exit code too, as `kubectl auth can-i` does.
 */
import { type AccessDecision, type Args, AUTH_CAN_I_WORDS, AUTH_WHOAMI_WORDS, DEFAULT_NAMESPACE, type ResourceAttributes } from 'objects';
import { asked } from '../../objects.ts';
import { said, switchArg } from '../requests.ts';

/** `nemia auth whoami`'s runner: the username and the groups of the caller. */
export async function authWhoami() {
  const { status } = await asked(AUTH_WHOAMI_WORDS.name, (c) => c.auth.whoami());
  said([`Username  ${status.userInfo.username}`, `Groups    [${status.userInfo.groups.join(' ')}]`]);
  return 0;
}

/** The one call the words typed name: `runs/approve` is the sub-resource approve of runs. */
const callOf = (args: Args) => {
  const [resource = '', ...rest] = String(args.resource).split('/');
  return {
    verb: args.verb as ResourceAttributes['verb'],
    resource,
    ...(rest.length === 0 ? {} : { subresource: rest.join('/') }),
    ...(typeof args.name === 'string' ? { name: args.name } : {}),
    ...(switchArg(args, 'allNamespaces') ? {} : { namespace: typeof args.namespace === 'string' ? args.namespace : DEFAULT_NAMESPACE }),
  } satisfies ResourceAttributes;
};

/** The roles that would allow a refused call, on one line: none, or not known where they could not be read. */
const rolesLine = ({ roles, incomplete, evaluationError }: AccessDecision) => {
  if (evaluationError !== undefined) return 'Roles   unknown';
  const named = [...roles.map((role) => `${role.kind}/${role.name}`), ...(incomplete ? ['one you may not see'] : [])];
  return `Roles   ${named.length === 0 ? 'none' : named.join(', ')}`;
};

/** The lines `decision` is printed as: yes or no, why, and, for a no, the roles and what could not be read. */
const linesOf = (decision: AccessDecision) => [
  decision.allowed ? 'yes' : 'no',
  `Reason  ${decision.reason}`,
  ...(decision.allowed ? [] : [rolesLine(decision)]),
  ...(decision.evaluationError === undefined ? [] : [`Error   ${decision.evaluationError}`]),
];

/**
 * `nemia auth can-i`'s runner: yes or no, why, and the roles that would allow a call refused; exit 0 for yes, 1 for no.
 * @param args The words typed, parsed against `AUTH_CAN_I_WORDS`.
 */
export async function authCanI(args: Args) {
  const payload = { spec: { resourceAttributes: [callOf(args)] } };
  const review = await asked(AUTH_CAN_I_WORDS.name, (c) => c.auth.canI({ payload }));
  const { decisions } = review.status;
  said(switchArg(args, 'json') ? JSON.stringify(review, null, 2).split('\n') : decisions.flatMap(linesOf));
  return decisions.every((decision) => decision.allowed) ? 0 : 1;
}
