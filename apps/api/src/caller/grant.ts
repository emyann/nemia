/**
 * What the judgement of the roles bound to a caller reads of a request of the `Api` (`grantRequestOf`, `grantCallerOf`), beside the
 * reading of the same request: the endpoint's verb, resource and sub-resource off objects' table of request
 * attributes, the name and factory its path names, and the run it reaches. The judgement is the package's (`grantOf`, proved), run for
 * every endpoint by the wrapper every group is built with (`readsBounded`, objects/answer-bound.ts).
 */
import type { GrantCaller, GrantRequest } from 'agent-orchestrator';

export { grantCallerOf } from 'agent-orchestrator';
import { DEFAULT_NAMESPACE, REQUEST_ATTRIBUTES, type ApiEndpointName, productNamed } from 'objects';

/** `value` as a record of its keys, or none where it is no object. */
const partsOf = (value: unknown) => (typeof value === 'object' && value !== null ? (value as Readonly<Record<string, unknown>>) : {});

/** `value` as a string, or null where it is none. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : null);

/** The row of objects' table of request attributes for `endpoint`, or undefined where it has none. */
const attributesOf = (endpoint: string) =>
  (REQUEST_ATTRIBUTES as Readonly<Record<string, (typeof REQUEST_ATTRIBUTES)[ApiEndpointName] | undefined>>)[endpoint];

/**
 * The run a request on `resource` names by `name`: the name itself of a run, the one its name carries of a product, null of any other.
 * @param resource The resource the request is on.
 * @param name The name it gives, or null where it gives none.
 */
export const runNamedBy = (resource: string, name: string | null) => {
  if (name === null || name === '') return null;
  if (resource === 'products') return productNamed(name)?.run ?? null;
  return resource === 'runs' ? name : null;
};

/**
 * The run the path of a request names with no factory beside it, as every read of one run and of its steps does, and the read of one
 * product by its name alone: null for any other.
 * @param endpoint The endpoint's name, `<group>.<endpoint>`.
 * @param params The request's path parameters.
 */
export const runNamedAlone = (endpoint: string, params: unknown) => {
  const path = partsOf(params);
  if (textOf(path.namespace) !== null) return null;
  return runNamedBy(attributesOf(endpoint)?.resource ?? '', textOf(path.name) ?? textOf(path.runId));
};

/**
 * The request the endpoint `endpoint` is as the roles judge it, and the command word that reaches it: none where the table has no row
 * for it. A list whose query asks `watch` is a watch. The name is the path's `name`, else its `runId`; the factory the path's
 * `namespace`, else the factory a `factories` read names (a factory is read in its own namespace; its writes stay judged
 * store-wide), else, where the path names a run alone, that run's (`runFactory`); the run the name where the resource is `runs`.
 * An endpoint judged as another (`judgedAs`: a product's removal, as the deletion of its run) is that other's request, on the run the
 * name in its path carries.
 * @param endpoint The endpoint's name, `<group>.<endpoint>`.
 * @param params The request's path parameters.
 * @param query The request's query.
 * @param runFactory The factory of the run the path names alone (`runFactoryOf`, run-factory.ts), or null where it names none, or none
 *   the store holds.
 */
export const grantRequestOf = (endpoint: string, params: unknown, query: unknown, runFactory: string | null) => {
  const row = attributesOf(endpoint);
  if (row === undefined) return undefined;
  const path = partsOf(params);
  const asked = partsOf(query).watch;
  if (row.judgedAs !== undefined) {
    const run = runNamedBy(row.resource, textOf(path.name));
    const judged = { ...row.judgedAs, subresource: null, name: run, factory: textOf(path.namespace), run } satisfies GrantRequest;
    return { request: judged satisfies GrantRequest as GrantRequest, command: row.command };
  }
  const name = textOf(path.name) ?? textOf(path.runId);
  const factory =
    textOf(path.namespace) ??
    (row.resource === 'factories' && row.verb === 'get' && row.subresource === null ? name : null) ??
    (runNamedAlone(endpoint, params) === null ? null : runFactory);
  const request = {
    verb: row.verb === 'list' && (asked === true || asked === 'true' || asked === '1') ? 'watch' : row.verb,
    resource: row.resource,
    subresource: row.subresource,
    name,
    factory,
    run: row.resource === 'runs' ? name : null,
  } satisfies GrantRequest;
  return { request, command: row.command };
};

/**
 * What a program factories share needs to be granted `request` outside the factories it serves, where no RoleBinding holds it: the
 * request's factory to declare the same program, where it names one, or a ClusterRoleBinding, which the person applies.
 * @param program The program's name.
 * @param request What the request asks.
 * @param resource The resource as a role's rule names it.
 */
const sharedRule = (program: string, request: GrantRequest, resource: string) => {
  const bind = `the person binds it for every factory: a ClusterRole with the rule (verbs ${request.verb}, resources ${resource}) and a ClusterRoleBinding to the Program ${program} that names no namespace, in a file sent with \`nemia apply -f <file>\``;
  return request.factory === null
    ? `No RoleBinding holds a program factories share where it acts in no factory. Ask in one of the factories it serves, or ${bind}.`
    : `No RoleBinding of ${request.factory} holds a program that does not serve it. Either ${request.factory} declares the same program, from the same version of the add-on or template that brings it, so the program serves it too, or ${bind}.`;
};

/**
 * The words of a call refused because no role grants it (`Forbidden`, reason `ungranted`), where a factory is at refuse or where the person
 * keeps the call (a command asked of them first, or out of an agent's reach), or where a session writes into a factory other than its own
 * (`outside`), which no mode lets through: the route, who called and what
 * the request asked (its verb, resource and sub-resource, the name, the command word), the factory that refuses, and how to add the rule:
 * a Role and a RoleBinding for the caller, proposed with `nemia propose`, or offered on the factory's Roles page from its ungranted
 * calls; for a program factories share, outside those it serves, what holds it there (`sharedRule`).
 * @param route The method and path of the request.
 * @param request What the request asks, in the words a role rule names it.
 * @param command The command word that reaches its endpoint, or null where none does.
 * @param who The subject that called.
 * @param factory The factory at refuse that refused it, or null where the person keeps the call.
 * @param outside Whether it was refused as a write of a session into a factory other than its own.
 */
export const ungrantedWords = (
  route: string,
  request: GrantRequest,
  command: string | null,
  who: Extract<GrantCaller, { readonly kind: 'subject' }>,
  factory: string | null,
  outside = false,
) => {
  const resource = request.subresource === null ? request.resource : `${request.resource}/${request.subresource}`;
  const asked = `${request.verb} ${resource}${request.name === null ? '' : ` ${request.name}`}${command === null ? '' : ` (nemia ${command})`}`;
  const at = factory ?? request.factory ?? who.factory ?? DEFAULT_NAMESPACE;
  const why = outside
    ? `the ${who.holds} ${who.name} ${who.factory === null ? 'works in no factory' : `works in ${who.factory}`} and this writes into ${request.factory}, which no access mode lets through without a role`
    : factory === null
      ? `the person keeps this command, which no access mode lets through without a role`
      : `the factory ${factory} refuses what no role grants`;
  const shared = who.holds === 'program' && who.factory === null;
  const rule = shared
    ? sharedRule(who.name, request, resource)
    : `Add the rule: write a Role with the rule (verbs ${request.verb}, resources ${resource}) and a RoleBinding to ${who.name} in a file, and send it with \`nemia propose -f <file> -n ${at} --title "<one line>"\`, or add it from the Roles page of the factory, /factories/${at}/roles, which offers it from the ungranted calls.`;
  const record =
    factory === null || outside
      ? ''
      : ` To record such calls instead of refusing them, the person runs \`nemia access ${factory} record\`.`;
  return `${route} asks to ${asked}, and no role grants it to the ${who.holds} ${who.name}: ${why}. ${rule}${record}`;
};

/**
 * The words of a call refused because no role bound to the user that made it grants it (`Forbidden`, reason `ungranted`): the route, what
 * the request asked, the user, and how to reach it: the owner binds the user a role that grants it. A user is held to its bindings
 * whatever its factory's access mode.
 * @param route The method and path of the request.
 * @param request What the request asks, in the words a role rule names it.
 * @param command The command word that reaches its endpoint, or null where none does.
 * @param user The name of the user that called.
 */
export const userUngrantedWords = (route: string, request: GrantRequest, command: string | null, user: string) => {
  const resource = request.subresource === null ? request.resource : `${request.resource}/${request.subresource}`;
  const asked = `${request.verb} ${resource}${request.name === null ? '' : ` ${request.name}`}${command === null ? '' : ` (nemia ${command})`}`;
  return `${route} asks to ${asked}, and no role bound to the user ${user} grants it: a user is held to its bindings whatever its factory's access mode. The owner binds it a role that does, a ClusterRoleBinding or a RoleBinding naming the User ${user}, written in a file and sent with \`nemia apply -f <file>\` (\`nemia get clusterroles\` lists the roles), or on the board's Roles page.`;
};

/**
 * The words of a write of a Secret refused to a session, whatever its roles (`sessionBarred`): who keeps it, and the command a person
 * types.
 * @param route The method and path of the request.
 * @param request What the request asks, in the words a role rule names it.
 * @param command The command word that reaches its endpoint, or null where none does.
 * @param who The subject that called.
 */
export const sessionBarredWords = (
  route: string,
  request: GrantRequest,
  command: string | null,
  who: Extract<GrantCaller, { readonly kind: 'subject' }>,
) => {
  const [secret, factory] = [request.name ?? '<secret>', request.factory ?? DEFAULT_NAMESPACE];
  const typed = command === 'delete' ? `nemia delete secrets/${secret} -n ${factory}` : `nemia ${command} ${factory} ${secret} <key>`;
  return `${route} writes a Secret, which no session does, whatever its roles: ${who.holds} ${who.name} asks a person to type ${typed}${command === 'factory secret set' ? ', the value on stdin' : ''}.`;
};

/**
 * The words of a call the person keeps (a command asked of them first, or out of an agent's reach) that no row of the table of request
 * attributes names, so no rule can grant it: the person does it.
 * @param route The method and path of the request.
 * @param who The subject that called.
 */
export const heldUnnamedWords = (route: string, who: GrantCaller) =>
  `${route} is a command the person keeps, and no role can grant it to the ${who.kind === 'user' ? 'user' : who.holds} ${who.name}: the person does it with their own nemia, or the board.`;
