/**
 * The port's `apply`: an object as `get` answers it, given whole under `object`, made where it is missing, written where it changes what is
 * served, and left alone where it does not, by the one rule `nemia apply` follows at a shell (`objects`' `applyReadOf` and `applyPlanOf`).
 * The arguments are checked and the object read before any request (`askedOf`); the object served is then read through the app with the
 * caller's `Authorization`, as any `get`, and the write planned is sent as its endpoint's own tool, so its bounds, its answer in parts
 * and every permission check of the app apply to it unchanged. The answer's last line says what was done. The words of each refusal are
 * the port's: a tool and its keys. port.ts hands it how an endpoint is read and called.
 */
import type { CallToolResult } from '@modelcontextprotocol/server';
import { Option, Predicate, Schema } from 'effect';
import { CLI_VERBS, TABLE, toolsOf } from 'agent-orchestrator';
import {
  API_VERSION,
  APPLY_RULES,
  type ApplyObject,
  applyPlanOf,
  applyReadOf,
  type ApplyUnplanned,
  type ApplyUnread,
  type ApplyWrite,
  DEFAULT_NAMESPACE,
  kindRouteOf,
  type MadeBy,
} from 'objects';
import { discovered } from '../discovery/discovery.ts';
import { answerChanged } from './bound.ts';
import { ROUTES, routeToolFor, textOf } from './general.ts';
import type { CalledTool } from './tools.ts';

/** The arguments of a call, by key. */
type CallArgs = Readonly<Record<string, unknown>>;

/** How apply reaches the api: a read of one endpoint, and a call of one whose answer ends on a line. */
export type ApplyVia = {
  readonly read: (tool: CalledTool, args: CallArgs) => Promise<CallToolResult>;
  readonly send: (tool: CalledTool, args: CallArgs, line: string) => Promise<CallToolResult>;
};

/** The keys a call takes. */
const KEYS: readonly string[] = ['object', 'namespace', 'dryRun', 'noTrust'];

/** The shape of a call, which the refusal of another one names. */
const SHAPE = 'apply takes the object whole under object, { "object": { apiVersion, kind, metadata, spec } }, as get answers it';

/** A refusal: the tool's error in `text`, which says what to do next. */
const refused = (text: string) => ({ isError: true, content: [{ type: 'text', text }] }) satisfies CallToolResult as CallToolResult;

/** What the api answered of an object, as the plan compares it. */
const Served = Schema.Struct({
  metadata: Schema.Struct({
    namespace: Schema.optionalKey(Schema.String),
    labels: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    resourceVersion: Schema.optionalKey(Schema.String),
  }),
  spec: Schema.optionalKey(Schema.Unknown),
});

/** The kinds the api serves. */
const kinds = () =>
  discovered.resources
    .filter((r) => !r.name.includes('/'))
    .map((r) => r.kind)
    .join(', ');

/** Why no object is read, as `why` says, naming the key to set or the tool to call. */
function unread(why: ApplyUnread) {
  switch (why.reason) {
    case 'no-object':
      return SHAPE;
    case 'version':
      return `apiVersion ${why.said} is not served: set apiVersion to ${API_VERSION} in the object`;
    case 'kind':
      return `the api serves no kind ${why.said}: set kind to one of ${kinds()}`;
    case 'name':
      return `a ${why.resource.kind} names itself by metadata.name: set it in the object`;
    case 'namespace':
      return `${why.resource.name}/${why.name} is in namespace ${why.filed} in the object, and namespace says ${why.asked}: leave namespace out, or make the two agree`;
  }
}

/** What makes an object apply does not: the port's tool of the command, or the command at a shell where the port has none. */
const makerOf = ({ command, words }: MadeBy) => {
  const entry = [...TABLE, ...CLI_VERBS].find(({ name }) => name === command);
  const [tool] = entry === undefined ? [] : toolsOf(entry);
  return tool === undefined ? `\`nemia ${command} ${words}\` at a shell` : tool.tool;
};

/** Why `read` is not written, as its plan says, naming the tool and the keys that do what was meant. */
function unplanned({ resource, name, where }: ApplyObject, why: ApplyUnplanned) {
  const at = `${resource.name}/${name}`;
  switch (why.reason) {
    case 'partial':
      return `${at} lacks ${why.lacks.join(', ')}, which a list and a write's answer leave out: call get with resource ${resource.name}, name ${name}${where === undefined ? '' : ` and namespace ${where}`}, and send that. Where the content is meant to be gone, leave status out of the object`;
    case 'spec':
      return `the spec of ${at} is not a ${resource.kind}'s (${why.message}): call explain with resource ${resource.singularName}.spec for its fields`;
    case 'step-file':
      return `a workflow is not made in a factory's namespace, and a step sent as its file is no step of a new one: call propose with the object in objects and namespace ${why.namespace}`;
    case 'no-update':
      return why.madeBy === undefined
        ? `${at} differs from what is served, and the api writes no ${resource.kind}: call explain with resource ${resource.name} to see what it takes`
        : `${at} differs from what is served, and a ${resource.kind} is not written by apply: make another with ${makerOf(why.madeBy)}`;
    case 'no-create':
      return why.madeBy === undefined
        ? `${at} is not served, and the api makes no ${resource.kind}: call explain with resource ${resource.name} to see what it takes`
        : `${at} is not served, and a ${resource.kind} is not made by apply: make it with ${makerOf(why.madeBy)}, then apply it`;
  }
}

/** What a call asks: the object read and the write's options, or the words of its refusal; nothing is asked of the api. */
function askedOf(args: CallArgs) {
  const other = Object.keys(args).filter((key) => !KEYS.includes(key));
  if (other.length > 0) return `${SHAPE}: ${other.join(', ')} ${other.length === 1 ? 'is no key' : 'are no keys'} of its own`;
  const { object, namespace, dryRun, noTrust } = args;
  for (const [key, value] of Object.entries({ dryRun, noTrust }))
    if (value !== undefined && typeof value !== 'boolean')
      return `apply takes ${key} as true or false: ${JSON.stringify(value)} is neither`;
  if (namespace !== undefined && typeof namespace !== 'string')
    return 'apply takes namespace as the name of a factory: give its name, or leave it out';
  const read = applyReadOf(object, discovered.resources, textOf(namespace));
  return read.kind === 'refused' ? unread(read) : { read: read.read, options: { dryRun: dryRun === true, noTrust: noTrust === true } };
}

/**
 * The read of the object `read` names, where a shell's apply reads it: outside a namespace where its kind has none, or where none is named
 * and the kind has a store-wide read that is not the library's; else in the namespace named, else in `default`.
 */
function readCallOf({ resource, name, where }: ApplyObject) {
  const routed = (scope: 'all' | 'namespace') => kindRouteOf(ROUTES, { verb: 'get', plural: resource.name, scope });
  const wide = !resource.namespaced || (where === undefined && !APPLY_RULES[resource.kind].library) ? routed('all') : undefined;
  const route = wide?.kind === 'route' ? wide : routed('namespace');
  if (route.kind === 'refused') return undefined;
  const tool = routeToolFor(route.endpoint);
  return { tool, args: tool.pathKeys.includes('namespace') ? { namespace: where ?? DEFAULT_NAMESPACE, name } : { name } };
}

/** A planned write's request as its endpoint's tool takes it: its path, its query and its payload, by key. */
const argsOf = ({ request }: ApplyWrite) =>
  ({ ...request.params, ...request.query, ...('payload' in request ? request.payload : {}) }) satisfies CallArgs as CallArgs;

/**
 * A call of `apply`: refused before any request where its arguments are not its own, else the object read, planned, and written where its
 * plan says so, the answer ending on what was done.
 * @param args The call's arguments, by key, but `answerPart`.
 * @param via How an endpoint is read and called, with the caller's own authority.
 * @param part The `answerPart` the call gave, undefined where it gave none.
 */
export async function applyCalled(args: CallArgs, via: ApplyVia, part: string | undefined) {
  const asked = askedOf(args);
  if (typeof asked === 'string') return refused(asked);
  const { read, options } = asked;
  const call = readCallOf(read);
  if (call === undefined) return refused(`${read.resource.name} are not read by name: call explain with resource ${read.resource.name}`);
  const answer = await via.read(call.tool, call.args);
  const body = answer.structuredContent;
  const missing = answer.isError === true && Predicate.isObject(body) && body.reason === 'NotFound';
  if (answer.isError === true && !missing) return answer;
  const served = missing ? null : Option.getOrUndefined(Schema.decodeUnknownOption(Served)(body));
  if (served === undefined)
    return refused(`${read.resource.name}/${read.name} was answered as no object: call get for it, and nothing was written`);
  const plan = applyPlanOf(read, served, options);
  if (plan.kind === 'refused') return refused(unplanned(read, plan));
  const line = `${read.resource.name}/${read.name} ${plan.kind === 'write' ? plan.done : 'unchanged'}${options.dryRun ? ' (dry run)' : ''}`;
  if (plan.kind === 'write') return via.send({ ...routeToolFor(plan.write.endpoint), name: 'apply' }, argsOf(plan.write), line);
  if (part !== undefined) return refused(answerChanged('apply'));
  return {
    content: [{ type: 'text', text: line }],
    structuredContent: {
      apiVersion: 'meta.k8s.io/v1',
      kind: 'PartialObjectMetadata',
      metadata: Predicate.hasProperty(body, 'metadata') ? body.metadata : undefined,
    },
  } satisfies CallToolResult as CallToolResult;
}
