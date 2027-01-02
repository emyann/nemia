/**
 * What each endpoint of the `Api` is, as a request to it is judged in Kubernetes' RBAC: its verb (one of `RESOURCE_VERBS`), its resource
 * (the first word of its path, the plural of a kind where it has one), its sub-resource (what follows, `retry` of `runs/retry`, null
 * for the resource itself), and the command word that reaches it (a verb's `served` link, or a general verb: `get`, `apply`,
 * `delete`, `label`,
 * `copy`), null where no verb does. The one table of this vocabulary: a rule of a Role names its resources and verbs from it
 * (`RULE_VOCABULARY`), the built-in roles are computed over it, and a request is looked up in it by the endpoint's name.
 * Typed over every endpoint name, so an endpoint the `Api` gains with no entry does not compile, and `attributesUnread` holds it to the
 * paths. Pure.
 */
import type { ApiEndpointName } from './api.ts';
import { RESOURCE_VERBS, type ResourceVerb } from './words.ts';
import { routeOf, takesWatch } from './discovery.ts';

/** A request's attributes, Kubernetes' (verb, resource, subresource), and the command word that links its endpoint. */
export type RequestAttributes = {
  readonly verb: ResourceVerb;
  readonly resource: string;
  readonly subresource: string | null;
  readonly command: string | null;
  /**
   * The verb and resource the roles judge the request as, where they are not its own: a product is removed by whoever may delete the run it
   * is of, so a rule names the run and never the product.
   */
  readonly judgedAs?: { readonly verb: ResourceVerb; readonly resource: string };
  /** Said of a list no client can watch, whose endpoint's query declares no `watch`: no rule names a `watch` of it. */
  readonly unwatched?: true;
};

const at = (verb: ResourceVerb, resource: string, subresource: string | null, command: string | null) =>
  ({ verb, resource, subresource, command }) satisfies RequestAttributes;

/**
 * The endpoints the `Api` serves by POST that only read, what they are asked being too much for a query: a draft of a file's spec, a
 * review of the calls a caller may do, a view to preview. Each is `create` in `REQUEST_ATTRIBUTES`, which is what the verb is to
 * access, and writes nothing, so the record of writes leaves it out.
 */
export const READS_BY_POST: readonly ApiEndpointName[] = ['agents.read', 'skills.read', 'workflows.read', 'auth.canI', 'views.preview'];

/** The attributes of each endpoint of the `Api`, by its `<group>.<endpoint>` name. */
export const REQUEST_ATTRIBUTES: { readonly [K in ApiEndpointName]: RequestAttributes } = {
  'runs.listAll': at('list', 'runs', null, 'get'),
  'runs.list': at('list', 'runs', null, 'get'),
  'runs.get': at('get', 'runs', null, 'get'),
  'runs.create': at('create', 'runs', null, 'start'),
  'runs.delete': at('delete', 'runs', null, 'delete'),
  'runs.refresh': at('create', 'runs', 'refresh', 'refresh'),
  'runs.prune': at('create', 'runs', 'prune', 'prune'),
  'runs.labels': at('create', 'runs', 'labels', 'label'),
  'runs.hold': at('create', 'runs', 'hold', 'hold'),
  'runs.unhold': at('delete', 'runs', 'hold', 'hold'),
  'runs.release': at('create', 'runs', 'release', 'release'),
  'runs.assign': at('create', 'runs', 'assignee', 'assign'),
  'runs.unassign': at('delete', 'runs', 'assignee', 'assign'),
  'runs.cancel': at('create', 'runs', 'cancel', 'cancel'),
  'runs.resend': at('create', 'runs', 'resend', 'resend'),
  'runs.retry': at('create', 'runs', 'retry', 'retry'),
  'runs.approve': at('create', 'runs', 'approve', 'approve'),
  'runs.route': at('create', 'runs', 'route', 'route'),
  'runs.condition': at('update', 'runs', 'conditions', 'condition'),
  'runs.duty': at('update', 'runs', 'conditions', 'condition'),
  'runs.exec': at('create', 'runs', 'exec', 'exec'),
  'runs.say': at('create', 'runs', 'say', 'say'),
  'runs.show': at('get', 'runs', null, 'get'),
  'runs.record': at('get', 'runs', 'record', 'record'),
  'runs.decision': at('get', 'runs', 'decision', 'decide'),
  'runs.baseFile': at('get', 'runs', 'base/files', null),
  'runs.changedFile': at('get', 'runs', 'changed/files', null),
  'files.upload': at('create', 'files', null, null),
  'files.link': at('create', 'files', null, 'upload link'),
  'files.content': at('get', 'files', 'content', 'inbox files'),
  'steps.step': at('get', 'runs', 'steps', 'step'),
  'steps.checkOutput': at('get', 'runs', 'tries/check/output', 'check-output'),
  'steps.log': at('get', 'runs', 'log', 'logs'),
  'steps.file': at('get', 'runs', 'files', 'step file'),
  'steps.gateFile': at('get', 'runs', 'gate/files', null),
  'steps.transcript': at('get', 'runs', 'transcript', 'step transcript'),
  'steps.transcriptStream': at('get', 'runs', 'transcript/stream', null),
  'cards.listAll': at('list', 'cards', null, 'get'),
  'cards.list': at('list', 'cards', null, 'get'),
  'cards.get': at('get', 'cards', null, 'get'),
  'cards.getAll': at('get', 'cards', null, 'get'),
  'cards.update': at('update', 'cards', null, 'apply'),
  'cards.create': at('create', 'cards', null, 'inbox add'),
  'cards.delete': at('delete', 'cards', null, 'delete'),
  'cards.start': at('create', 'cards', 'start', 'start'),
  'cards.queue': at('create', 'cards', 'queue', 'inbox queue'),
  'cards.unqueue': at('create', 'cards', 'unqueue', 'inbox queue'),
  'cards.resend': at('create', 'cards', 'resend', 'inbox resend'),
  'cards.labels': at('create', 'cards', 'labels', 'label'),
  'cards.attach': at('create', 'cards', 'files', 'inbox attach'),
  'cards.detach': at('delete', 'cards', 'files', 'inbox detach'),
  'factories.listAll': at('list', 'factories', null, 'get'),
  'factories.get': at('get', 'factories', null, 'get'),
  'factories.put': at('update', 'factories', null, 'apply'),
  'factories.words': at('get', 'factories', 'words', 'factory words'),
  'factories.putWords': at('update', 'factories', 'words', 'factory words'),
  'factories.setAccess': at('update', 'factories', 'access', 'access'),
  'factories.setRetention': at('update', 'factories', 'retention', 'retention'),
  'factories.commands': at('get', 'factories', 'commands', 'factory commands'),
  'factories.commandsAll': at('list', 'factorycommands', null, null),
  'factories.delete': at('delete', 'factories', null, 'delete'),
  'factories.deletion': at('get', 'factories', 'deletion', null),
  'factories.trust': at('create', 'factories', 'trust', 'factory trust'),
  'factories.create': at('create', 'factories', null, 'factory add'),
  'factories.export': at('get', 'factories', 'export', 'factory move'),
  'factories.exportLink': at('create', 'factories', 'export/link', 'factory move'),
  'factories.permissions': at('get', 'factories', 'permissions', 'factory permissions'),
  'factories.search': at('get', 'factories', 'search', 'factory search'),
  'factories.home': at('get', 'factories', 'home', 'factory home'),
  'factories.import': at('create', 'factories', 'import', 'factory move'),
  'factories.adopt': at('create', 'factories', 'adopt', 'factory adopt'),
  'factories.upgrade': at('create', 'factories', 'upgrade', 'factory upgrade'),
  'factories.resolve': at('create', 'factories', 'resolve', 'factory resolve'),
  'mcpservers.listLibrary': at('list', 'mcpservers', null, 'get'),
  'mcpservers.getLibrary': at('get', 'mcpservers', null, 'get'),
  'mcpservers.putLibrary': at('update', 'mcpservers', null, 'apply'),
  'mcpservers.deleteLibrary': at('delete', 'mcpservers', null, 'delete'),
  'mcpservers.list': at('list', 'mcpservers', null, 'get'),
  'mcpservers.get': at('get', 'mcpservers', null, 'get'),
  'mcpservers.put': at('update', 'mcpservers', null, 'apply'),
  'mcpservers.delete': at('delete', 'mcpservers', null, 'delete'),
  'mcpservers.signIn': at('create', 'mcpservers', 'sign-in', null),
  'mcpservers.signInState': at('get', 'mcpservers', 'sign-in', 'factory server sign-in'),
  'mcpservers.signInCallback': at('create', 'mcpservers', 'sign-in/callback', null),
  'mcpservers.signOut': at('delete', 'mcpservers', 'sign-in', null),
  'schedules.list': at('list', 'schedules', null, 'get'),
  'schedules.get': at('get', 'schedules', null, 'get'),
  'schedules.put': at('update', 'schedules', null, 'apply'),
  'schedules.delete': at('delete', 'schedules', null, 'delete'),
  'triggers.list': at('list', 'triggers', null, 'get'),
  'triggers.get': at('get', 'triggers', null, 'get'),
  'triggers.put': at('update', 'triggers', null, 'apply'),
  'triggers.delete': at('delete', 'triggers', null, 'delete'),
  'hires.list': at('list', 'hires', null, 'get'),
  'hires.get': at('get', 'hires', null, 'get'),
  'hires.put': at('update', 'hires', null, 'apply'),
  'hires.delete': at('delete', 'hires', null, 'delete'),
  'libraryadds.list': at('list', 'libraryadds', null, 'get'),
  'libraryadds.get': at('get', 'libraryadds', null, 'get'),
  'libraryadds.put': at('update', 'libraryadds', null, 'apply'),
  'libraryadds.delete': at('delete', 'libraryadds', null, 'delete'),
  'skilluses.list': at('list', 'skilluses', null, 'get'),
  'skilluses.get': at('get', 'skilluses', null, 'get'),
  'skilluses.put': at('update', 'skilluses', null, 'apply'),
  'skilluses.delete': at('delete', 'skilluses', null, 'delete'),
  'secrets.list': at('list', 'secrets', null, 'get'),
  'secrets.get': at('get', 'secrets', null, 'get'),
  'secrets.delete': at('delete', 'secrets', null, 'delete'),
  'secrets.setKey': at('update', 'secrets', 'keys', 'factory secret set'),
  'secrets.unsetKey': at('delete', 'secrets', 'keys', 'factory secret unset'),
  'volumes.list': at('list', 'volumes', null, 'get'),
  'volumes.get': at('get', 'volumes', null, 'get'),
  'volumes.files': at('get', 'volumes', 'files', 'repo files'),
  'volumes.lines': at('get', 'volumes', 'files', 'repo lines'),
  'volumes.content': at('get', 'volumes', 'files/content', null),
  'volumes.search': at('get', 'volumes', 'search', 'repo search'),
  'volumes.commits': at('get', 'volumes', 'commits', 'repo log'),
  'volumes.put': at('update', 'volumes', null, 'apply'),
  'volumes.delete': at('delete', 'volumes', null, 'delete'),
  'workflows.listLibrary': at('list', 'workflows', null, 'get'),
  'workflows.getLibrary': at('get', 'workflows', null, 'get'),
  'workflows.replaceLibrary': at('update', 'workflows', null, 'apply'),
  'workflows.deleteLibrary': at('delete', 'workflows', null, 'delete'),
  'workflows.list': at('list', 'workflows', null, 'get'),
  'workflows.get': at('get', 'workflows', null, 'get'),
  'workflows.create': at('create', 'workflows', null, null),
  'workflows.replace': at('update', 'workflows', null, 'apply'),
  'workflows.delete': at('delete', 'workflows', null, 'delete'),
  'workflows.step': at('get', 'workflows', 'steps', 'workflows step'),
  'workflows.keys': at('get', 'workflow-keys', null, 'workflows keys'),
  'workflows.read': at('create', 'workflows', 'read', null),
  'agents.listLibrary': at('list', 'agents', null, 'get'),
  'agents.getLibrary': at('get', 'agents', null, 'get'),
  'agents.replaceLibrary': at('update', 'agents', null, 'apply'),
  'agents.deleteLibrary': at('delete', 'agents', null, 'delete'),
  'agents.tryLibrary': at('create', 'agents', 'try', 'agents run'),
  'agents.copyLibrary': at('create', 'agents', 'copy', 'copy'),
  'agents.putInstructions': at('update', 'agents', 'instructions', 'agents custom'),
  'agents.list': at('list', 'agents', null, 'get'),
  'agents.get': at('get', 'agents', null, 'get'),
  'agents.create': at('create', 'agents', null, null),
  'agents.replace': at('update', 'agents', null, 'apply'),
  'agents.delete': at('delete', 'agents', null, 'delete'),
  'agents.card': at('get', 'agents', 'card', 'agents card'),
  'agents.sources': at('get', 'agent-sources', null, 'agents sources'),
  'agents.instructions': at('get', 'agents', 'instructions', 'agents custom'),
  'agents.read': at('create', 'agents', 'read', null),
  'skills.listLibrary': at('list', 'skills', null, 'get'),
  'skills.getLibrary': at('get', 'skills', null, 'get'),
  'skills.replaceLibrary': at('update', 'skills', null, 'apply'),
  'skills.deleteLibrary': at('delete', 'skills', null, 'delete'),
  'skills.copyLibrary': at('create', 'skills', 'copy', 'copy'),
  'skills.install': at('create', 'skills', 'install', 'skills add'),
  'skills.update': at('create', 'skills', 'update', 'skills update'),
  'skills.filesLibrary': at('get', 'skills', 'files', null),
  'skills.list': at('list', 'skills', null, 'get'),
  'skills.get': at('get', 'skills', null, 'get'),
  'skills.create': at('create', 'skills', null, null),
  'skills.replace': at('update', 'skills', null, 'apply'),
  'skills.files': at('get', 'skills', 'files', null),
  'skills.read': at('create', 'skills', 'read', null),
  'addOns.listAll': at('list', 'addons', null, 'get'),
  'addOns.get': at('get', 'addons', null, 'get'),
  'addOns.icon': at('get', 'addons', 'icon', null),
  'places.listAll': at('list', 'places', null, 'get'),
  'places.get': at('get', 'places', null, 'get'),
  'templates.listAll': at('list', 'templates', null, 'get'),
  'templates.get': at('get', 'templates', null, 'get'),
  'templates.workflows': at('get', 'templates', 'workflows', null),
  'templates.workflow': at('get', 'templates', 'workflows', null),
  'templates.agents': at('get', 'templates', 'agents', null),
  'templates.agent': at('get', 'templates', 'agents', null),
  'templates.skills': at('get', 'templates', 'skills', null),
  'templates.skill': at('get', 'templates', 'skills', null),
  'templates.programs': at('get', 'templates', 'programs', null),
  'templates.program': at('get', 'templates', 'programs', null),
  'factoryTemplate.get': at('get', 'factories', 'template', null),
  'factoryTemplate.workflows': at('get', 'factories', 'template/workflows', null),
  'factoryTemplate.workflow': at('get', 'factories', 'template/workflows', null),
  'factoryTemplate.agents': at('get', 'factories', 'template/agents', null),
  'factoryTemplate.agent': at('get', 'factories', 'template/agents', null),
  'factoryTemplate.skills': at('get', 'factories', 'template/skills', null),
  'factoryTemplate.skill': at('get', 'factories', 'template/skills', null),
  'factoryTemplate.programs': at('get', 'factories', 'template/programs', null),
  'factoryTemplate.program': at('get', 'factories', 'template/programs', null),
  'factoryTemplate.files': at('get', 'factories', 'template/files', null),
  'programs.list': at('list', 'programs', null, 'get'),
  'programs.get': at('get', 'programs', null, 'get'),
  'programs.log': at('get', 'programs', 'log', 'programs log'),
  'programs.restart': at('create', 'programs', 'restart', 'programs restart'),
  'subscriptions.listAll': at('list', 'subscriptions', null, 'get'),
  'subscriptions.get': at('get', 'subscriptions', null, 'get'),
  'subscriptions.put': at('update', 'subscriptions', null, 'apply'),
  'subscriptions.unsubscribe': at('delete', 'subscriptions', null, 'delete'),
  'products.listAll': { ...at('list', 'products', null, 'get'), unwatched: true },
  'products.list': { ...at('list', 'products', null, 'get'), unwatched: true },
  'products.getAll': at('get', 'products', null, 'get'),
  'products.get': at('get', 'products', null, 'get'),
  'products.content': at('get', 'products', 'content', 'download'),
  'products.delete': { ...at('delete', 'products', null, 'delete'), judgedAs: { verb: 'delete', resource: 'runs' } },
  'ungrantedcalls.listAll': at('list', 'ungrantedcalls', null, 'get'),
  'ungrantedcalls.list': at('list', 'ungrantedcalls', null, 'get'),
  'ungrantedcalls.getAll': at('get', 'ungrantedcalls', null, 'get'),
  'ungrantedcalls.get': at('get', 'ungrantedcalls', null, 'get'),
  'users.listAll': at('list', 'users', null, 'get'),
  'users.get': at('get', 'users', null, 'get'),
  'events.listAll': at('list', 'events', null, 'get'),
  'events.list': at('list', 'events', null, 'get'),
  'events.getAll': at('get', 'events', null, 'get'),
  'events.get': at('get', 'events', null, 'get'),
  'proposals.list': at('list', 'proposals', null, 'get'),
  'proposals.get': at('get', 'proposals', null, 'get'),
  'proposals.create': at('create', 'proposals', null, 'propose'),
  'proposals.approve': at('create', 'proposals', 'approve', 'proposals approve'),
  'proposals.decline': at('create', 'proposals', 'decline', 'proposals decline'),
  'proposals.undo': at('create', 'proposals', 'undo', 'propose'),
  'discovery.resources': at('get', 'discovery', null, 'explain'),
  'server.health': at('get', 'health', null, null),
  'server.series': at('get', 'series', null, 'series'),
  'server.metrics': at('get', 'metrics', null, null),
  'server.server': at('get', 'server', null, 'server'),
  'server.startScan': at('create', 'server', 'scan', 'server scan'),
  'server.stopScan': at('delete', 'server', 'scan', 'server scan'),
  'server.daemon': at('get', 'daemon', null, 'daemon'),
  'server.daemonLog': at('get', 'daemon', 'log', 'daemon log'),
  'server.models': at('get', 'models', null, null),
  'server.stats': at('get', 'stats', null, 'stats'),
  'server.paused': at('get', 'pause', null, 'paused'),
  'server.setPauseTimeout': at('update', 'pause', 'timeout', 'pause-timeout'),
  'server.pause': at('create', 'pause', null, 'pause'),
  'server.resume': at('delete', 'pause', null, 'resume'),
  'server.wall': at('get', 'wall', null, 'bare'),
  'server.pruneStrays': at('create', 'strays', 'prune', 'prune'),
  'server.allowBare': at('update', 'wall', 'bare', 'bare'),
  'server.disallowBare': at('delete', 'wall', 'bare', 'bare'),
  'server.wait': at('get', 'feed', 'wait', 'wait'),
  'server.feed': at('get', 'feed', 'stream', null),
  'nemia.status': at('get', 'nemia', null, 'status'),
  'nemia.memory': at('get', 'nemia', 'memory', 'memory'),
  'nemia.policy': at('get', 'policy', null, 'policy'),
  'nemia.confirmRule': at('update', 'policy', 'rules', 'policy confirm'),
  'nemia.dropRule': at('delete', 'policy', 'rules', 'policy rm'),
  'nemia.propose': at('update', 'policy', 'proposal', 'policy propose'),
  'nemia.reach': at('get', 'policy', 'reach', 'policy reach'),
  'nemia.chat': at('get', 'nemia', 'chat', null),
  'nemia.chatStream': at('get', 'nemia', 'chat/stream', null),
  'nemia.chatSend': at('create', 'nemia', 'chat/send', null),
  'nemia.chatStop': at('create', 'nemia', 'chat/stop', null),
  'nemia.chatAnswer': at('create', 'nemia', 'chat/answer', null),
  'nemia.chatRead': at('create', 'nemia', 'chat/read', null),
  'readiness.read': at('get', 'readiness', null, 'doctor'),
  'readiness.fix': at('create', 'readiness', 'fixes', 'doctor fix'),
  'readiness.fixOf': at('get', 'readiness', 'fixes', null),
  'readiness.fixOutput': at('get', 'readiness', 'fixes/output', null),
  'readiness.turn': at('create', 'readiness', 'turns', null),
  'readiness.turnOf': at('get', 'readiness', 'turns', null),
  'readiness.signIn': at('create', 'readiness', 'sign-ins', null),
  'readiness.signInState': at('get', 'readiness', 'sign-ins', null),
  'readiness.signInCode': at('create', 'readiness', 'sign-ins/code', null),
  'readiness.signInCancel': at('delete', 'readiness', 'sign-ins', null),
  'folders.list': at('list', 'folders', null, null),
  'folders.repository': at('create', 'folders', 'repository', null),
  'folders.make': at('create', 'repositories', null, null),
  'upgrades.start': at('create', 'upgrades', null, 'upgrade'),
  'upgrades.upgradeOf': at('get', 'upgrades', null, null),
  'upgrades.output': at('get', 'upgrades', 'output', null),
  'pairings.ask': at('create', 'pairings', null, null),
  'pairings.claim': at('create', 'pairings', 'claim', null),
  'pairings.list': at('list', 'pairings', null, 'pairings ls'),
  'pairings.approve': at('create', 'pairings', 'approve', 'pairings approve'),
  'links.mint': at('create', 'links', null, 'open'),
  'links.claim': at('create', 'links', 'claim', null),
  'tokens.list': at('list', 'tokens', null, 'token ls'),
  'tokens.mint': at('create', 'tokens', null, 'token add'),
  'tokens.retire': at('delete', 'tokens', null, 'token rm'),
  'views.catalog': at('get', 'view-catalog', null, 'views catalog'),
  'views.preview': at('create', 'view-previews', null, 'views preview'),
  'auth.whoami': at('get', 'selfsubjectreview', null, 'auth whoami'),
  'auth.canI': at('create', 'selfsubjectaccessreviews', null, 'auth can-i'),
  'audit.list': at('list', 'auditevents', null, 'audit'),
  'session.signIn': at('create', 'session', null, null),
  'session.signOut': at('delete', 'session', null, null),
  'roles.list': at('list', 'roles', null, 'get'),
  'roles.get': at('get', 'roles', null, 'get'),
  'roles.put': at('update', 'roles', null, 'apply'),
  'roles.delete': at('delete', 'roles', null, 'delete'),
  'catalogs.listAll': at('list', 'catalogs', null, 'get'),
  'catalogs.get': at('get', 'catalogs', null, 'get'),
  'catalogs.add': at('create', 'catalogs', null, 'catalogs add'),
  'catalogs.put': at('update', 'catalogs', null, 'apply'),
  'catalogs.update': at('create', 'catalogs', 'update', 'catalogs update'),
  'catalogs.install': at('create', 'catalogs', 'install', 'plugins add'),
  'catalogs.updatePlugin': at('create', 'catalogs', 'plugins/update', 'plugins update'),
  'catalogs.delete': at('delete', 'catalogs', null, 'delete'),
  'clusterroles.listAll': at('list', 'clusterroles', null, 'get'),
  'clusterroles.get': at('get', 'clusterroles', null, 'get'),
  'clusterroles.put': at('update', 'clusterroles', null, 'apply'),
  'clusterroles.delete': at('delete', 'clusterroles', null, 'delete'),
  'rolebindings.list': at('list', 'rolebindings', null, 'get'),
  'rolebindings.get': at('get', 'rolebindings', null, 'get'),
  'rolebindings.put': at('update', 'rolebindings', null, 'apply'),
  'rolebindings.delete': at('delete', 'rolebindings', null, 'delete'),
  'clusterrolebindings.listAll': at('list', 'clusterrolebindings', null, 'get'),
  'clusterrolebindings.get': at('get', 'clusterrolebindings', null, 'get'),
  'clusterrolebindings.put': at('update', 'clusterrolebindings', null, 'apply'),
  'clusterrolebindings.delete': at('delete', 'clusterrolebindings', null, 'delete'),
};

/**
 * The resource of a rule that names the attributes: the resource, and `<resource>/<sub-resource>` where it has one.
 * @param attributes The request's resource and its sub-resource, null for none.
 */
export const ruleResourceOf = (attributes: Pick<RequestAttributes, 'resource' | 'subresource'>) =>
  attributes.subresource === null ? attributes.resource : `${attributes.resource}/${attributes.subresource}`;

/**
 * Each resource a rule may name, with the verbs the table gives it: `watch` beside every `list` that can be watched, as discovery says
 * them, and none for a request judged as another (`judgedAs`), which the rules of that other grant. What a rule that names a resource or a
 * verb outside it is refused by.
 * @param table The attributes of each endpoint, `REQUEST_ATTRIBUTES` by default.
 */
export const ruleVocabularyOf = (table: Readonly<Record<string, RequestAttributes>> = REQUEST_ATTRIBUTES) => {
  const found = new Map<string, Set<ResourceVerb>>();
  for (const attributes of Object.values(table)) {
    if (attributes.judgedAs !== undefined) continue;
    const key = ruleResourceOf(attributes);
    const verbs = found.get(key) ?? new Set<ResourceVerb>();
    verbs.add(attributes.verb);
    if (attributes.verb === 'list' && attributes.unwatched !== true) verbs.add('watch');
    found.set(key, verbs);
  }
  return [...found].map(([resource, verbs]) => ({ resource, verbs: RESOURCE_VERBS.filter((verb) => verbs.has(verb)) }));
};

/**
 * What answers a gate that names a role, by that role's name in a rule's `resourceNames`: a permission of the vocabulary no endpoint
 * serves, as Kubernetes' `approve` on `signers`, judged where a run's step is approved or sent back. No built-in role for people grants
 * it, `admin` included; the built-in `system:gates` grants it, on every gate, to the user `owner` alone, and `own-proposals`,
 * `wider-access`, `unvouched-code` and `factory-instruction` each grant their own name, which the act `admin` leaves out asks for.
 */
export const GATE_RESOURCES: readonly string[] = ['gates/answer'];

/** Each resource a rule may name, with its verbs: `ruleVocabularyOf` of the table, then what answers a gate, which no endpoint serves. */
export const RULE_VOCABULARY = [
  ...ruleVocabularyOf(),
  ...GATE_RESOURCES.map((resource) => ({ resource, verbs: ['create'] as ResourceVerb[] })),
];

/**
 * What answers what waits on a person, each a resource as a rule writes it: a step approved or tried again, a proposal approved or
 * declined. Only the built-in `admin` role grants them, so a role that acts but does not answer (`edit`) and one that also answers are
 * told apart by the roles.
 */
export const ANSWER_RESOURCES: readonly string[] = ['runs/approve', 'runs/retry', 'proposals/approve', 'proposals/decline'];

/**
 * What grants or reveals access, each a plural, which covers its sub-resources too: the roles and their bindings, the tokens, the
 * pairings and links, the session, the policy and a factory's access mode (`factories/access`), the audit record (`auditevents`,
 * which names every caller's token and what each wrote), the daemon's log (`daemon/log`, which shows the work of every factory, and
 * whatever an error prints) and the folders of the machine's disk, which show what lies outside every factory. Only the built-in
 * `admin` role reaches them.
 */
export const ACCESS_RESOURCES: readonly string[] = [
  'roles',
  'clusterroles',
  'rolebindings',
  'clusterrolebindings',
  'tokens',
  'users',
  'ungrantedcalls',
  'pairings',
  'links',
  'session',
  'policy',
  'factories/access',
  'auditevents',
  'daemon/log',
  'folders',
];

/**
 * What acts on the machine outside every factory, each a plural covering its sub-resources: the catalogs and their plugins, a need's
 * fix and a harness's turn (`readiness`), an upgrade, a new repository, whether sessions run with no wall (`wall`), and how long a
 * factory's runs keep their folders, which are removed for good (`factories/retention`). Only the built-in `admin` role grants their
 * writes; `view` and `edit` still read them.
 */
export const MACHINE_RESOURCES: readonly string[] = ['catalogs', 'readiness', 'upgrades', 'repositories', 'wall', 'factories/retention'];

/** The verb a kind route does, as discovery reads it. */
const verbOfRoute = (route: NonNullable<ReturnType<typeof routeOf>>) => {
  const byMethod =
    route.method === 'GET'
      ? 'get'
      : route.method === 'POST'
        ? 'create'
        : route.method === 'PUT'
          ? 'update'
          : route.method === 'PATCH'
            ? 'patch'
            : 'delete';
  if (route.sub !== null) return byMethod;
  if (!route.item) return route.method === 'GET' ? 'list' : 'create';
  return byMethod;
};

/** An endpoint as it is read here: its method, its path and its query. */
type TableEndpoint = { readonly method: string; readonly path: string; readonly query?: Parameters<typeof takesWatch>[0] };

/** What an Api is read as here: its groups, each its endpoints by name. */
type TableApi = {
  readonly groups: Readonly<Record<string, { readonly identifier: string; readonly endpoints: Readonly<Record<string, TableEndpoint>> }>>;
};

/** Every endpoint of `api` as `<group>.<endpoint>`, beside its method and path. */
const endpointsOf = (api: TableApi) =>
  Object.values(api.groups).flatMap((group) =>
    Object.entries(group.endpoints).map(([name, endpoint]) => ({ name: `${group.identifier}.${name}`, ...endpoint })),
  );

/**
 * Each break of the table against `api`, a sentence naming the endpoint and its fix: an endpoint with no entry, an entry for no endpoint,
 * and a route of a kind's plural whose entry disagrees with what its path says (the resource, the sub-resource, the verb) or, for a list,
 * with whether its query takes a `watch`.
 * @param api The Api whose endpoints are read.
 * @param table The attributes of each endpoint, `REQUEST_ATTRIBUTES` by default.
 * @param plurals The plural of each kind the api serves, whose routes are held to their paths.
 */
export const attributesUnread = (
  api: TableApi,
  table: Readonly<Record<string, RequestAttributes | undefined>> = REQUEST_ATTRIBUTES,
  plurals: readonly string[],
) => {
  const endpoints = endpointsOf(api);
  const names = new Set(endpoints.map((e) => e.name));
  const missing = endpoints
    .filter((e) => table[e.name] === undefined)
    .map((e) => `${e.name} has no entry in REQUEST_ATTRIBUTES: give it its verb, resource, sub-resource and command word.`);
  const extra = Object.keys(table)
    .filter((name) => !names.has(name))
    .map((name) => `${name} is an entry of REQUEST_ATTRIBUTES for no endpoint of the Api: take it out.`);
  const disagree = endpoints.flatMap((e) => {
    const entry = table[e.name];
    const route = routeOf(e.method, e.path);
    if (entry === undefined || route === null || !plurals.includes(route.plural)) return [];
    const sub = route.sub?.startsWith('steps/') ? route.sub.slice('steps/'.length) : route.sub;
    if (entry.verb === 'list' && (entry.unwatched === true) === takesWatch(e.query))
      return [
        `${e.name}'s query ${takesWatch(e.query) ? 'takes' : 'declares no'} watch, and its entry in REQUEST_ATTRIBUTES says otherwise: correct its unwatched.`,
      ];
    return entry.resource === route.plural && entry.subresource === sub && entry.verb === verbOfRoute(route)
      ? []
      : [
          `${e.name} reads as ${verbOfRoute(route)} on ${route.plural}${sub === null ? '' : `/${sub}`} by its path, and its entry in REQUEST_ATTRIBUTES says otherwise: correct the entry.`,
        ];
  });
  return [...missing, ...extra, ...disagree];
};

/** An entry of the command table as the check reads it: its name, what it serves and the general verb it is. */
type LinkingEntry = {
  readonly name: string;
  readonly served?: readonly { readonly endpoint: string }[];
  readonly general?: string;
};

/** Whether a kind route has the shape the general verb `verb` calls. */
const generalFits = (verb: string, route: NonNullable<ReturnType<typeof routeOf>>) => {
  if (verb === 'get') return route.method === 'GET' && route.sub === null;
  if (verb === 'apply') return route.method === 'PUT' && route.item && route.sub === null;
  if (verb === 'delete') return route.method === 'DELETE' && route.item && route.sub === null;
  if (verb === 'label') return route.method === 'POST' && route.item && route.sub === 'labels';
  return verb === 'copy' && route.method === 'POST' && route.item && route.sub === 'copy';
};

/**
 * Each command word of the table that does not link its endpoint, a sentence each: a word that is no verb's `served` link of the endpoint
 * nor a general verb reaching its route, and an endpoint marked with no word that a verb links.
 * @param api The Api whose endpoints are read.
 * @param entries The command table's entries, the shell's and the client's.
 * @param table The attributes of each endpoint, `REQUEST_ATTRIBUTES` by default.
 * @param plurals The plural of each kind the api serves, whose routes a general verb reaches.
 */
export const commandsUnlinked = (
  api: TableApi,
  entries: readonly LinkingEntry[],
  table: Readonly<Record<string, RequestAttributes | undefined>> = REQUEST_ATTRIBUTES,
  plurals: readonly string[],
) =>
  endpointsOf(api).flatMap((e) => {
    const entry = table[e.name];
    if (entry === undefined) return [];
    const route = routeOf(e.method, e.path);
    const kindRoute = route !== null && plurals.includes(route.plural) ? route : null;
    const linkedBy = entries.filter((x) => (x.served ?? []).some((link) => link.endpoint === e.name)).map((x) => x.name);
    const general =
      kindRoute === null ? [] : entries.filter((x) => x.general !== undefined && generalFits(x.general, kindRoute)).map((x) => x.name);
    if (entry.command === null)
      return linkedBy.length === 0 ? [] : [`${e.name} has no command word in REQUEST_ATTRIBUTES and ${linkedBy[0]} links it: name it.`];
    return [...linkedBy, ...general].includes(entry.command)
      ? []
      : [`${e.name} names the command ${entry.command} in REQUEST_ATTRIBUTES, which links no such endpoint: correct the word.`];
  });
