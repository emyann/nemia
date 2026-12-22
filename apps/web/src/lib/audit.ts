/**
 * A recorded write as the board says it: where it leads (`writtenHref`, the page of what it wrote, where the board has one), what it
 * did in words and under which glyph (`writeWords`), and what it was aimed at (`writtenWords`). Pure.
 */
import { DEFAULT_NAMESPACE, type AuditObjectRef } from 'objects';
import type { GlyphName } from '@/components/look';
import { namespaceOf } from './factories.ts';

/** A page of the board, as the router's link takes it. */
type WrittenLink =
  | { readonly to: '/runs/$runId'; readonly params: { readonly runId: string } }
  | { readonly to: '/runs/$runId/steps/$step'; readonly params: { readonly runId: string; readonly step: string } }
  | { readonly to: '/inbox/$name'; readonly params: { readonly name: string } }
  | { readonly to: '/factories/$factory/inbox/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/proposals/$name'; readonly params: { readonly factory: string; readonly name: string } }
  | { readonly to: '/factories/$factory/roles'; readonly params: { readonly factory: string } }
  | { readonly to: '/tokens'; readonly params?: undefined }
  | { readonly to: '/roles'; readonly params?: undefined };

/**
 * The page of what a write was aimed at, or none where the board has no page for it or the write deleted it: a run, or a run's step; a
 * card, in the default factory's inbox or its own factory's; a proposal; the Tokens page; a factory's roles and their bindings, or the
 * store-wide Roles.
 * @param ref What the write was aimed at.
 * @param verb The write's verb: a delete leaves nothing to open.
 */
export function writtenHref(ref: AuditObjectRef | undefined, verb: string) {
  if (ref === undefined || verb === 'delete') return null;
  const { resource, name, step } = ref;
  const factory = namespaceOf(ref.namespace);
  if (resource === 'runs' && name !== undefined)
    return (
      step === undefined
        ? { to: '/runs/$runId', params: { runId: name } }
        : { to: '/runs/$runId/steps/$step', params: { runId: name, step } }
    ) satisfies WrittenLink;
  if (resource === 'cards' && name !== undefined)
    return (
      factory === DEFAULT_NAMESPACE
        ? { to: '/inbox/$name', params: { name } }
        : { to: '/factories/$factory/inbox/$name', params: { factory, name } }
    ) satisfies WrittenLink;
  if (resource === 'proposals' && name !== undefined)
    return { to: '/factories/$factory/proposals/$name', params: { factory, name } } satisfies WrittenLink;
  if (resource === 'tokens') return { to: '/tokens' } satisfies WrittenLink;
  if (resource === 'roles' || resource === 'rolebindings')
    return { to: '/factories/$factory/roles', params: { factory } } satisfies WrittenLink;
  if (resource === 'clusterroles' || resource === 'clusterrolebindings') return { to: '/roles' } satisfies WrittenLink;
  return null;
}

/** What a write did, for the feed: the glyph of what it touched and the words that follow who made it. */
type WriteWords = {
  /** The look's glyph of what was written. */
  readonly glyph: GlyphName;
  /** What the caller did, in the past tense, ending where the object's name follows (`approved`, `paused the store`). */
  readonly did: string;
};

/** The glyph of each resource a write names; any other takes the settings' glyph. */
const RESOURCE_GLYPH: Readonly<Record<string, GlyphName>> = {
  runs: 'runs',
  cards: 'inbox',
  files: 'doc',
  factories: 'factory',
  volumes: 'folder',
  folders: 'folder',
  repositories: 'folder',
  mcpservers: 'mcp',
  schedules: 'schedule',
  triggers: 'trigger',
  hires: 'agents',
  agents: 'agents',
  skills: 'skills',
  skilluses: 'skills',
  workflows: 'workflows',
  libraryadds: 'library',
  catalogs: 'library',
  proposals: 'proposals',
  tokens: 'tokens',
  pairings: 'tokens',
  links: 'tokens',
  session: 'tokens',
  roles: 'roles',
  rolebindings: 'roles',
  clusterroles: 'roles',
  clusterrolebindings: 'roles',
  readiness: 'setup',
  nemia: 'home',
};

/** What each endpoint's write did, where the board has words for it; any other is said from its verb and resource. */
const DID: Readonly<Record<string, string>> = {
  'runs.create': 'started',
  'runs.delete': 'deleted',
  'runs.refresh': 'refreshed',
  'runs.prune': 'pruned',
  'runs.labels': 'labelled',
  'runs.hold': 'held',
  'runs.unhold': 'lifted the hold on',
  'runs.release': 'released',
  'runs.assign': 'assigned',
  'runs.unassign': 'unassigned',
  'runs.cancel': 'cancelled',
  'runs.resend': 'sent on',
  'runs.retry': 'retried',
  'runs.approve': 'approved',
  'runs.route': 'routed',
  'runs.say': 'said something to',
  'files.upload': 'uploaded a file',
  'cards.create': 'filed a card',
  'cards.update': 'edited',
  'cards.delete': 'deleted',
  'cards.start': 'started',
  'cards.queue': 'queued',
  'cards.unqueue': 'unqueued',
  'cards.resend': 'sent on',
  'cards.labels': 'labelled',
  'cards.attach': 'attached a file to',
  'cards.detach': 'detached a file from',
  'factories.create': 'created a factory',
  'factories.put': 'changed',
  'factories.putWords': 'rewrote the rules of',
  'factories.setAccess': 'changed the access of',
  'factories.delete': 'deleted',
  'factories.trust': 'trusted',
  'factories.import': 'imported a factory',
  'factories.adopt': 'adopted',
  'factories.upgrade': 'upgraded',
  'factories.resolve': 'resolved the upgrade of',
  'proposals.create': 'proposed a change',
  'proposals.approve': 'approved',
  'proposals.decline': 'declined',
  'proposals.undo': 'undid',
  'server.pause': 'paused the store',
  'server.resume': 'resumed the store',
  'server.setPauseTimeout': 'set the pause timeout',
  'server.allowBare': 'allowed sessions to run with no wall',
  'server.disallowBare': 'took back sessions with no wall',
  'upgrades.start': 'started an upgrade of the server',
  'tokens.mint': 'made a token',
  'tokens.retire': 'retired a token',
  'pairings.ask': 'asked to pair a device',
  'pairings.claim': 'claimed a pairing',
  'pairings.approve': 'approved a pairing',
  'links.mint': 'made a sign-in link',
  'links.claim': 'signed in with a link',
  'session.signIn': 'signed in',
  'session.signOut': 'signed out',
  'nemia.chatSend': 'wrote to Nemia',
  'nemia.chatStop': 'stopped Nemia',
  'nemia.chatAnswer': 'answered Nemia',
  'nemia.chatRead': 'read Nemia’s chat',
  'nemia.confirmRule': 'confirmed a rule of Nemia',
  'nemia.dropRule': 'dropped a rule of Nemia',
  'nemia.propose': 'proposed a rule for Nemia',
};

/** A verb in the past tense, for a write the board has no words of its own for. */
const VERB_DID: Readonly<Record<string, string>> = { create: 'created', update: 'changed', patch: 'changed', delete: 'deleted' };

/** The store-wide resources, which name no object a person would look for. */
const STORE_WIDE: readonly string[] = ['pause', 'wall', 'upgrades', 'policy', 'session'];

/**
 * What a write did, in words a person reads after who made it: the board's own for the endpoints it knows (`approved`, `paused the
 * store`), a condition by its name from the request's path (`wrote the condition ci on`), and any other from its verb and what it was
 * aimed at (`changed schedules`).
 * @param event The endpoint, the verb, the request's path and what it was aimed at.
 */
export function writeWords(event: {
  readonly endpoint: string;
  readonly verb: string;
  readonly requestURI: string;
  readonly objectRef?: AuditObjectRef | undefined;
}) {
  const resource = event.objectRef?.resource ?? '';
  const glyph = RESOURCE_GLYPH[resource] ?? 'settings';
  if (event.endpoint === 'runs.condition') {
    const name =
      event.requestURI
        .split('/')
        .filter((part) => part !== '')
        .pop() ?? '';
    return {
      glyph,
      did: name === '' || name === 'conditions' ? 'wrote a condition on' : `wrote the condition ${name} on`,
    } satisfies WriteWords;
  }
  const known = DID[event.endpoint];
  if (known !== undefined) return { glyph, did: known } satisfies WriteWords;
  const sub = event.objectRef?.subresource;
  const what = [resource, sub].filter((part) => part !== undefined && part !== '').join(' ');
  return { glyph, did: `${VERB_DID[event.verb] ?? event.verb} ${what}`.trim() } satisfies WriteWords;
}

/**
 * What a write was aimed at, as the feed names it after what was done: a run or a card by its name alone, a run's step before its run
 * (`design of <run>`), any other named object as `<resource>/<name>`, and nothing for a write that names no object or a store-wide one.
 * @param ref What the write was aimed at.
 */
export function writtenWords(ref: AuditObjectRef | undefined) {
  if (ref === undefined || ref.name === undefined || STORE_WIDE.includes(ref.resource)) return '';
  if (ref.resource === 'runs') return ref.step === undefined ? ref.name : `${ref.step} of ${ref.name}`;
  if (ref.resource === 'cards' || ref.resource === 'factories') return ref.name;
  return `${ref.resource}/${ref.name}`;
}
