/**
 * The endpoint a general verb calls for a kind: the first route of the `Api` that is of the plural asked, of the shape its verb calls
 * and in the scope asked, or the reason none is. Pure, and proved by `contracts/kind-route.contract.ts`.
 */
import type { KindAsk, KindRouteEntry, KindRouteOf } from '../contracts/kind-route.contract.ts';

export type { KindAsk, KindRoute, KindRouteEntry, KindRouteOf, KindRouteRefusal, KindScope, KindVerb } from '../contracts/kind-route.contract.ts';

/** Whether `t` is the shape of route `verb` calls, whatever its plural and scope. */
const shaped = (t: KindRouteEntry, verb: KindAsk['verb']) =>
  verb === 'list'
    ? t.method === 'GET' && !t.item && t.sub === null
    : verb === 'get'
      ? t.method === 'GET' && t.item && t.sub === null
      : verb === 'apply'
        ? t.method === 'PUT' && t.item && t.sub === null
        : verb === 'delete'
          ? t.method === 'DELETE' && t.item && t.sub === null
          : verb === 'label'
            ? t.method === 'POST' && t.item && t.sub === 'labels'
            : t.method === 'POST' && t.item && t.sub === 'copy';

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
  if (!routes.some((t) => t.plural === ask.plural)) return { kind: 'refused', reason: 'unserved' };
  if (!routes.some((t) => t.plural === ask.plural && shaped(t, ask.verb))) return { kind: 'refused', reason: 'verb' };
  return { kind: 'refused', reason: 'scope' };
};
