/**
 * A write `objects`' `applyPlanOf` planned, sent through the typed client: a table total over the endpoints a planned write names, so one
 * the rule gains fails this client's typecheck until it is sent here, each entry the client's own call of it.
 */
import type { ApplyEndpoint, ApplyRequests, ApplyWrite } from 'objects';
import type { Call } from './kinds.ts';

/** How each endpoint a planned write names is called. */
const SENDS: { readonly [E in ApplyEndpoint]: (request: ApplyRequests[E]) => Call<unknown> } = {
  'agents.create': (request) => (c) => c.agents.create(request),
  'agents.replace': (request) => (c) => c.agents.replace(request),
  'agents.replaceLibrary': (request) => (c) => c.agents.replaceLibrary(request),
  'cards.update': (request) => (c) => c.cards.update(request),
  'catalogs.put': (request) => (c) => c.catalogs.put(request),
  'clusterrolebindings.put': (request) => (c) => c.clusterrolebindings.put(request),
  'clusterroles.put': (request) => (c) => c.clusterroles.put(request),
  'factories.put': (request) => (c) => c.factories.put(request),
  'hires.put': (request) => (c) => c.hires.put(request),
  'libraryadds.put': (request) => (c) => c.libraryadds.put(request),
  'mcpservers.put': (request) => (c) => c.mcpservers.put(request),
  'rolebindings.put': (request) => (c) => c.rolebindings.put(request),
  'roles.put': (request) => (c) => c.roles.put(request),
  'schedules.put': (request) => (c) => c.schedules.put(request),
  'skills.create': (request) => (c) => c.skills.create(request),
  'skills.replace': (request) => (c) => c.skills.replace(request),
  'skills.replaceLibrary': (request) => (c) => c.skills.replaceLibrary(request),
  'skilluses.put': (request) => (c) => c.skilluses.put(request),
  'subscriptions.put': (request) => (c) => c.subscriptions.put(request),
  'triggers.put': (request) => (c) => c.triggers.put(request),
  'volumes.put': (request) => (c) => c.volumes.put(request),
  'workflows.create': (request) => (c) => c.workflows.create(request),
  'workflows.replace': (request) => (c) => c.workflows.replace(request),
  'workflows.replaceLibrary': (request) => (c) => c.workflows.replaceLibrary(request),
};

/**
 * The call that sends `write`.
 * @param write The write planned: its endpoint, and what it is sent.
 */
export const sendOf = <E extends ApplyEndpoint>(write: ApplyWrite<E>) => SENDS[write.endpoint](write.request);
