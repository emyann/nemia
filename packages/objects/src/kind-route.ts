/**
 * The endpoint a general verb calls for a kind: the first route of the `Api` that is of the plural asked, of the shape its verb calls
 * and in the scope asked, or the reason none is. Pure, and proved by `contracts/kind-route.contract.ts`.
 */
import type { KindAsk, KindRouteEntry, KindRouteOf } from '../contracts/kind-route.contract.ts';

export type { KindAsk, KindRoute, KindRouteOf, KindScope, KindVerb } from '../contracts/kind-route.contract.ts';

/** The shape of the route each verb calls: its method, whether a name follows the plural, and its sub-resource, null for the kind's own. */
const SHAPES: Readonly<
  Record<KindAsk['verb'], { readonly method: KindRouteEntry['method']; readonly item: boolean; readonly sub: string | null }>
> = {
  list: { method: 'GET', item: false, sub: null },
  get: { method: 'GET', item: true, sub: null },
  apply: { method: 'PUT', item: true, sub: null },
  delete: { method: 'DELETE', item: true, sub: null },
  label: { method: 'POST', item: true, sub: 'labels' },
  copy: { method: 'POST', item: true, sub: 'copy' },
};

/** Whether `t` is the shape of route `verb` calls, whatever its plural and scope. */
const shaped = (t: KindRouteEntry, verb: KindAsk['verb']) => {
  const shape = SHAPES[verb];
  return t.method === shape.method && t.item === shape.item && t.sub === shape.sub;
};

/** Whether `t` is a route `ask` may call, the kind namespaced or not. */
const fitsIn = (t: KindRouteEntry, ask: KindAsk, namespaced: boolean) =>
  t.plural === ask.plural && shaped(t, ask.verb) && (ask.scope === 'all' ? !t.namespaced : t.namespaced === namespaced);

/**
 * The endpoint of the first route that fits `ask`, or why none does.
 * @param routes Every route of the Api as discovery reads it, each beside its endpoint, in order.
 * @param ask The verb, the kind's plural and the scope asked.
 */
export const kindRouteOf: KindRouteOf = (routes, ask) => {
  const namespaced = routes.some((t) => t.plural === ask.plural && t.namespaced);
  const found = routes.find((t) => fitsIn(t, ask, namespaced));
  if (found !== undefined) return { kind: 'route', endpoint: found.endpoint };
  const served = routes.some((t) => t.plural === ask.plural);
  const verbed = routes.some((t) => t.plural === ask.plural && shaped(t, ask.verb));
  return { kind: 'refused', reason: !served ? 'unserved' : !verbed ? 'verb' : 'scope' };
};

/**
 * Every endpoint of `routes` that a call of one of `verbs` can be resolved to, whatever its kind and scope: what a general verb reaches,
 * so what admits it (the floor of an agent's standing token) can judge each as that verb.
 * @param routes Every route of the Api as discovery reads it, each beside its endpoint, in order.
 * @param verbs The verbs a general verb asks.
 */
export const endpointsOfVerbs = (routes: readonly KindRouteEntry[], verbs: readonly KindAsk['verb'][]) =>
  routes.filter((t) => verbs.some((verb) => shaped(t, verb))).map((t) => t.endpoint);
