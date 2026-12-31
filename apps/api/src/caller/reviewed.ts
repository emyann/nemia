/**
 * The call a caller asks whether it may do, as the api would judge it (`reviewedCallOf`): the endpoint the asked words name is found in the
 * `Api`, the path a request of it would carry is built from them, and that request is read as the real one is, by `grantRequestOf` and
 * `callKept`. The answer of a gate that names a role, which no endpoint serves, is made here.
 */
import type { GrantRequest } from 'agent-orchestrator';
import {
  Api,
  GATE_RESOURCES,
  REQUEST_ATTRIBUTES,
  type ApiEndpointName,
  type ResourceAttributes,
  RULE_VOCABULARY,
  ruleResourceOf,
} from 'objects';
import { callKept } from './entry.ts';
import { grantRequestOf } from './grant.ts';

/** An endpoint as the asked words find it: its name, its attributes, its method and the keys its path takes. */
export type AskedEndpoint = {
  readonly endpoint: string;
  readonly verb: string;
  readonly rule: string;
  readonly method: string;
  readonly takes: readonly string[];
};

/** Every endpoint of the `Api`. */
export const ASKED_ENDPOINTS: readonly AskedEndpoint[] = Object.values(Api.groups).flatMap((group) =>
  Object.values(group.endpoints).map((one) => {
    const endpoint = `${group.identifier}.${one.identifier}` as ApiEndpointName;
    const row = REQUEST_ATTRIBUTES[endpoint];
    const takes = [...one.path.matchAll(/:(\w+)/g)].flatMap(([, key]) => (key === undefined ? [] : [key]));
    return { endpoint, verb: row.verb, rule: ruleResourceOf(row), method: one.method, takes };
  }),
);

/** `text` as a request names it: none where it is absent or empty, which Kubernetes reads as every one. */
const given = (text: string | undefined) => (text === undefined || text === '' ? undefined : text);

/** The resource `asked` names, as a role rule writes it. */
const ruleOf = (asked: ResourceAttributes) => ruleResourceOf({ resource: asked.resource, subresource: given(asked.subresource) ?? null });

/** The verbs of the resource `rule` no rule names since the roles judge them as another request (`judgedAs`), as a product's `delete`. */
const judgedVerbs = (rule: string) =>
  Object.values(REQUEST_ATTRIBUTES).flatMap((row) => (row.judgedAs !== undefined && ruleResourceOf(row) === rule ? [row.verb] : []));

/**
 * Which key of `asked` names what the roles judge nothing by: its resource, its sub-resource, or a verb that resource does not take, with
 * the verbs it does; none where a rule could name the call, or the request it is judged as.
 * @param asked The call asked about.
 */
export const unnamedIn = (asked: ResourceAttributes) => {
  const row = RULE_VOCABULARY.find((entry) => entry.resource === ruleOf(asked));
  if (row !== undefined) {
    const verbs = [...row.verbs, ...judgedVerbs(row.resource)];
    return verbs.includes(asked.verb) ? undefined : ({ key: 'verb', verbs } as const);
  }
  const known = RULE_VOCABULARY.some((entry) => entry.resource === asked.resource || entry.resource.startsWith(`${asked.resource}/`));
  return { key: known ? 'subresource' : 'resource', verbs: [] } as const;
};

/**
 * The request `asked` is as the roles judge it, whether the person keeps it, and whether it is asked of every factory (`everywhere`), as
 * where the path takes a factory and none is asked: a call made always names one there. None where no rule can name it (`unnamedIn`).
 * Of the endpoints of its words, one whose path takes a factory exactly where one is asked, else any; what that path does not take is
 * not read, since the call could not carry it.
 * @param asked The call asked about.
 * @param runFactory The factory of the run it names, read as the call's own judgement reads it (`runFactoryOf`), or null where it names
 *   none.
 * @param endpoints The endpoints it is found among.
 */
export const reviewedCallOf = (
  asked: ResourceAttributes,
  runFactory: string | null,
  endpoints: readonly AskedEndpoint[] = ASKED_ENDPOINTS,
) => {
  const name = given(asked.name);
  const namespace = given(asked.namespace);
  const rule = ruleOf(asked);
  if (GATE_RESOURCES.includes(rule) && asked.verb === 'create') {
    const parts = { resource: asked.resource, subresource: given(asked.subresource) ?? null };
    return {
      request: {
        verb: asked.verb,
        ...parts,
        name: name ?? null,
        factory: namespace ?? null,
        run: null,
      } satisfies GrantRequest as GrantRequest,
      held: true,
      everywhere: namespace === undefined,
    };
  }
  const verb = asked.verb === 'watch' ? 'list' : asked.verb;
  const named = endpoints.filter((one) => one.rule === rule && one.verb === verb);
  const found = named.find((one) => one.takes.includes('namespace') === (namespace !== undefined)) ?? named[0];
  if (found === undefined) return undefined;
  const params = Object.fromEntries(
    Object.entries({ name, runId: name, namespace }).filter(([key, value]) => value !== undefined && found.takes.includes(key)),
  );
  const read = grantRequestOf(found.endpoint, params, asked.verb === 'watch' ? { watch: true } : {}, runFactory);
  if (read === undefined) return undefined;
  return {
    request: read.request satisfies GrantRequest,
    held: callKept(found.endpoint, { method: found.method }),
    everywhere: found.takes.includes('namespace') && read.request.factory === null,
  };
};
