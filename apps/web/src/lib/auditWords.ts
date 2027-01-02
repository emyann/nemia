/**
 * A recorded write in the words a person reads (`auditSaid`): what was done (`approved`), what it was done to (`design in <run>`) and the
 * mark that shows it, for every endpoint that writes (`DEEDS`, held to `objects`' table by `test/audit-words.test.ts`); a write that did
 * not go through is said as tried. Beside it, who made it (`auditBy`), an edit made outside Nemia, which names nobody (`outsideSaid`), and
 * the days a list of entries falls on (`auditDays`). Pure.
 */
import { actorWords, auditAt, type AuditEntry, type AuditEvent, type OutsideEdit } from 'objects';
import { dayKey } from './runWords.ts';

/** What was done, as it is said once done; the key is how it is said of a write that did not go through. */
const DONE = {
  add: 'added',
  adopt: 'adopted',
  allow: 'allowed',
  answer: 'answered',
  approve: 'approved',
  ask: 'asked',
  assign: 'assigned',
  cancel: 'cancelled',
  change: 'changed',
  'clean up': 'cleaned up',
  confirm: 'confirmed',
  copy: 'copied',
  create: 'created',
  decline: 'declined',
  delete: 'deleted',
  end: 'ended',
  finish: 'finished',
  'give back': 'gave back',
  hold: 'held',
  import: 'imported',
  install: 'installed',
  label: 'labelled',
  make: 'made',
  'merge the base into': 'asked to merge the base into',
  pause: 'paused',
  propose: 'proposed',
  queue: 'queued',
  read: 'read',
  refresh: 'refreshed',
  release: 'released',
  remove: 'removed',
  'report on': 'reported on',
  reset: 'reset',
  resolve: 'resolved',
  resume: 'resumed',
  retire: 'retired',
  retry: 'retried',
  route: 'routed',
  run: 'ran',
  send: 'sent',
  'send again': 'sent again',
  'send back': 'sent back',
  sign: 'signed',
  start: 'started',
  restart: 'restarted',
  stop: 'stopped',
  'stop allowing': 'stopped allowing',
  subscribe: 'subscribed',
  'take back the approval of': 'took back the approval of',
  'take back the merge of the base into': 'took back the merge of the base into',
  'take back the retry of': 'took back the retry of',
  tell: 'told',
  trust: 'trusted',
  try: 'tried',
  unqueue: 'unqueued',
  unsubscribe: 'unsubscribed',
  update: 'updated',
  upgrade: 'upgraded',
} as const;

/** What a write did, as it is said of one that did not go through. */
type Done = keyof typeof DONE;

/** The marks a write is drawn with, each a kind of thing done. */
export type AuditMark =
  | 'add'
  | 'approve'
  | 'change'
  | 'decline'
  | 'hold'
  | 'key'
  | 'label'
  | 'pause'
  | 'person'
  | 'play'
  | 'remove'
  | 'report'
  | 'retry'
  | 'say'
  | 'send'
  | 'stop'
  | 'undo'
  | 'upgrade';

/** One endpoint's write: its mark, what was done, and what it was done to, which stands before the object's name where it has one. */
type Deed = readonly [mark: AuditMark, done: Done, to: string];

/** Every endpoint that writes. What a step of a run is written is said by the step and the run alone, its `to` left unsaid. */
export const DEEDS: Readonly<Record<string, Deed>> = {
  'runs.create': ['play', 'start', 'a run'],
  'runs.delete': ['remove', 'delete', 'the run'],
  'runs.refresh': ['retry', 'refresh', 'the run'],
  'runs.prune': ['remove', 'clean up', 'the run'],
  'runs.labels': ['label', 'label', 'the run'],
  'runs.hold': ['hold', 'hold', 'the run'],
  'runs.unhold': ['play', 'end', 'the hold on the run'],
  'runs.release': ['play', 'release', 'the run'],
  'runs.assign': ['person', 'assign', 'the run'],
  'runs.unassign': ['person', 'give back', 'the run'],
  'runs.cancel': ['stop', 'cancel', 'the run'],
  'runs.resend': ['send', 'send again', 'the run'],
  'runs.retry': ['retry', 'retry', 'a step of the run'],
  'runs.approve': ['approve', 'approve', 'a step of the run'],
  'runs.route': ['send', 'route', 'a step of the run'],
  'runs.condition': ['report', 'report on', 'a step of the run'],
  'runs.duty': ['report', 'report on', 'a duty of the run'],
  'runs.exec': ['play', 'run', 'a command in the run'],
  'runs.say': ['say', 'tell', 'a step of the run'],
  'products.delete': ['remove', 'remove', 'the file'],
  'files.upload': ['add', 'add', 'a file'],
  'files.link': ['key', 'create', 'a link to upload a file'],
  'cards.update': ['change', 'change', 'the card'],
  'cards.create': ['add', 'add', 'a card'],
  'cards.delete': ['remove', 'delete', 'the card'],
  'cards.start': ['play', 'start', 'the card'],
  'cards.queue': ['play', 'queue', 'the card'],
  'cards.unqueue': ['undo', 'unqueue', 'the card'],
  'cards.resend': ['send', 'send again', 'the card'],
  'cards.labels': ['label', 'label', 'the card'],
  'cards.attach': ['add', 'add', 'a file to the card'],
  'cards.detach': ['remove', 'remove', 'a file from the card'],
  'factories.put': ['change', 'change', 'the factory'],
  'factories.putWords': ['change', 'change', 'the rules of the factory'],
  'factories.setAccess': ['key', 'change', 'who may do what in the factory'],
  'factories.setRetention': ['change', 'change', 'how long the factory keeps folders'],
  'factories.delete': ['remove', 'delete', 'the factory'],
  'factories.trust': ['key', 'trust', 'the factory'],
  'factories.create': ['add', 'create', 'a factory'],
  'factories.exportLink': ['key', 'create', 'a link to export the factory'],
  'factories.import': ['add', 'import', 'a factory'],
  'factories.adopt': ['add', 'adopt', 'a template for the factory'],
  'factories.upgrade': ['upgrade', 'upgrade', 'the factory'],
  'factories.resolve': ['change', 'resolve', 'a conflict in the factory'],
  'mcpservers.putLibrary': ['change', 'change', 'the library’s MCP server'],
  'mcpservers.deleteLibrary': ['remove', 'delete', 'the library’s MCP server'],
  'mcpservers.put': ['change', 'change', 'the MCP server'],
  'mcpservers.delete': ['remove', 'delete', 'the MCP server'],
  'mcpservers.signIn': ['key', 'start', 'a sign-in to the MCP server'],
  'mcpservers.signInCallback': ['key', 'sign', 'in to an MCP server'],
  'mcpservers.signOut': ['key', 'sign', 'out of the MCP server'],
  'schedules.put': ['change', 'change', 'the schedule'],
  'schedules.delete': ['remove', 'delete', 'the schedule'],
  'triggers.put': ['change', 'change', 'the trigger'],
  'triggers.delete': ['remove', 'delete', 'the trigger'],
  'hires.put': ['person', 'change', 'who fills'],
  'hires.delete': ['person', 'reset', 'who fills'],
  'libraryadds.put': ['add', 'add', 'the library item'],
  'libraryadds.delete': ['remove', 'remove', 'the library item'],
  'skilluses.put': ['change', 'change', 'who gets the skill'],
  'skilluses.delete': ['remove', 'remove', 'the skill'],
  'programs.restart': ['play', 'restart', 'the program'],
  'secrets.setKey': ['key', 'change', 'a key of the secret'],
  'secrets.unsetKey': ['remove', 'remove', 'a key of the secret'],
  'secrets.delete': ['remove', 'remove', 'the secret'],
  'volumes.put': ['change', 'change', 'the volume'],
  'volumes.delete': ['remove', 'remove', 'the volume'],
  'workflows.replaceLibrary': ['change', 'change', 'the library’s workflow'],
  'workflows.deleteLibrary': ['remove', 'delete', 'the library’s workflow'],
  'workflows.create': ['add', 'create', 'a workflow'],
  'workflows.replace': ['change', 'change', 'the workflow'],
  'workflows.delete': ['remove', 'delete', 'the workflow'],
  'agents.replaceLibrary': ['change', 'change', 'the library’s agent'],
  'agents.deleteLibrary': ['remove', 'delete', 'the library’s agent'],
  'agents.tryLibrary': ['play', 'try', 'the agent'],
  'agents.copyLibrary': ['add', 'copy', 'into the library the agent'],
  'agents.putInstructions': ['change', 'change', 'the instructions of the agent'],
  'agents.create': ['add', 'create', 'an agent'],
  'agents.replace': ['change', 'change', 'the agent'],
  'agents.delete': ['remove', 'delete', 'the agent'],
  'skills.replaceLibrary': ['change', 'change', 'the library’s skill'],
  'skills.deleteLibrary': ['remove', 'delete', 'the library’s skill'],
  'skills.copyLibrary': ['add', 'copy', 'into the library the skill'],
  'skills.install': ['add', 'install', 'the skill'],
  'skills.update': ['upgrade', 'update', 'the skill'],
  'skills.create': ['add', 'create', 'a skill'],
  'skills.replace': ['change', 'change', 'the skill'],
  'subscriptions.put': ['say', 'subscribe', 'to the activity feed'],
  'subscriptions.unsubscribe': ['say', 'unsubscribe', 'from the activity feed'],
  'proposals.create': ['send', 'propose', 'a change'],
  'proposals.approve': ['approve', 'approve', 'the proposal'],
  'proposals.decline': ['decline', 'decline', 'the proposal'],
  'proposals.undo': ['undo', 'propose', 'to undo the proposal'],
  'server.startScan': ['play', 'start', 'a scan of the disk'],
  'server.stopScan': ['pause', 'stop', 'the scan of the disk'],
  'server.setPauseTimeout': ['change', 'change', 'how long a pause waits'],
  'server.pause': ['pause', 'pause', 'all factories'],
  'server.resume': ['play', 'resume', 'all factories'],
  'server.pruneStrays': ['remove', 'clean up', 'files nothing names'],
  'server.allowBare': ['key', 'allow', 'sessions with no wall'],
  'server.disallowBare': ['key', 'stop allowing', 'sessions with no wall'],
  'nemia.confirmRule': ['approve', 'confirm', 'a rule for Nemia'],
  'nemia.dropRule': ['remove', 'remove', 'a rule of Nemia’s'],
  'nemia.propose': ['send', 'propose', 'rules for Nemia'],
  'nemia.chatSend': ['say', 'send', 'Nemia a message'],
  'nemia.chatStop': ['stop', 'stop', 'Nemia’s turn'],
  'nemia.chatAnswer': ['say', 'answer', 'Nemia’s question'],
  'nemia.chatRead': ['say', 'read', 'Nemia’s chat'],
  'readiness.fix': ['play', 'start', 'a setup fix'],
  'readiness.turn': ['play', 'start', 'a test turn'],
  'readiness.signIn': ['key', 'start', 'signing in to a harness'],
  'readiness.signInCode': ['key', 'send', 'the code of a harness sign-in'],
  'readiness.signInCancel': ['stop', 'cancel', 'a harness sign-in'],
  'folders.repository': ['add', 'make', 'a folder a repository'],
  'folders.make': ['add', 'create', 'a repository'],
  'upgrades.start': ['upgrade', 'start', 'an upgrade of the server'],
  'pairings.ask': ['key', 'ask', 'to pair a device'],
  'pairings.claim': ['key', 'finish', 'pairing a device'],
  'pairings.approve': ['approve', 'approve', 'a device'],
  'links.mint': ['key', 'create', 'a sign-in link'],
  'links.claim': ['key', 'sign', 'in with a link'],
  'tokens.mint': ['key', 'create', 'a token'],
  'tokens.retire': ['remove', 'retire', 'the token'],
  'session.signIn': ['key', 'sign', 'in'],
  'session.signOut': ['key', 'sign', 'out'],
  'roles.put': ['key', 'change', 'the role'],
  'roles.delete': ['remove', 'delete', 'the role'],
  'catalogs.add': ['add', 'add', 'a catalog'],
  'catalogs.put': ['key', 'change', 'the trust of the catalog'],
  'catalogs.update': ['upgrade', 'update', 'the catalog'],
  'catalogs.install': ['add', 'install', 'a plugin from the catalog'],
  'catalogs.updatePlugin': ['upgrade', 'update', 'a plugin from the catalog'],
  'catalogs.delete': ['remove', 'remove', 'the catalog'],
  'clusterroles.put': ['key', 'change', 'the role for all factories'],
  'clusterroles.delete': ['remove', 'delete', 'the role for all factories'],
  'rolebindings.put': ['key', 'change', 'the role binding'],
  'rolebindings.delete': ['remove', 'delete', 'the role binding'],
  'clusterrolebindings.put': ['key', 'change', 'the role binding for all factories'],
  'clusterrolebindings.delete': ['remove', 'delete', 'the role binding for all factories'],
};

/** What a write of an endpoint the table does not name did, by its verb: one a newer api serves. */
const BY_VERB: Readonly<Record<string, readonly [AuditMark, Done]>> = {
  create: ['add', 'create'],
  update: ['change', 'change'],
  patch: ['change', 'change'],
  delete: ['remove', 'delete'],
};

/** A write in words: `<who> <done> <to> <name>`. */
export type AuditSaid = {
  readonly mark: AuditMark;
  /** What was done (`approved`), or that it was tried (`tried to approve`). */
  readonly done: string;
  /** What it was done to, before its name (`the card`); empty for a step of a run, which its name says whole. */
  readonly to: string;
  /** The name of what was written: an object's own, or `<step> in <run>`; null for a write that names none. */
  readonly name: string | null;
  /** How it ended where it did not go through: the api turned it away, or broke on it; null for one that went through. */
  readonly ended: 'refused' | 'failed' | null;
};

/** The asks a person can take back by the same endpoint, and how the write that takes one back (`takesBack`) is said. */
const TAKEN_BACK: Readonly<Record<string, Deed>> = {
  'runs.retry': ['undo', 'take back the retry of', 'the run'],
  'runs.approve': ['undo', 'take back the approval of', 'the run'],
  'runs.refresh': ['undo', 'take back the merge of the base into', 'the run'],
};

/**
 * What a write did: its endpoint's, but where it takes an earlier one back, or is a refresh that merges the base, which its step or its
 * undo tells, the work sent back where words went with it.
 */
function deedOf({ endpoint, verb, objectRef: ref, takesBack, takeBack, words }: AuditEvent) {
  const back = takesBack === true ? TAKEN_BACK[endpoint] : undefined;
  if (back !== undefined) return back;
  if (endpoint === 'runs.refresh' && words !== undefined) return ['send', 'send back', 'the run'] satisfies Deed;
  if (endpoint === 'runs.refresh' && (ref?.step !== undefined || takeBack !== undefined))
    return ['retry', 'merge the base into', 'the run'] satisfies Deed;
  return DEEDS[endpoint] ?? ([...(BY_VERB[verb] ?? BY_VERB.update), ref?.resource ?? endpoint] satisfies Deed);
}

/**
 * A recorded write in words.
 * @param event The recorded write.
 */
export function auditSaid(event: AuditEvent) {
  const { objectRef: ref, responseStatus } = event;
  const [mark, does, to] = deedOf(event);
  const went = responseStatus.status === 'Success';
  const step = ref?.name === undefined ? undefined : ref.step;
  return {
    mark,
    done: went ? DONE[does] : `tried to ${does}`,
    to: step === undefined ? to : '',
    name: step === undefined ? (ref?.name ?? null) : `${step} in ${ref?.name}`,
    ended: went ? null : responseStatus.code >= 500 ? 'failed' : 'refused',
  } satisfies AuditSaid;
}

/**
 * Who made a write, in a word or two, and what they made it through: the token a person presented, or the run an agent worked in.
 * @param event The recorded write.
 */
export function auditBy(event: AuditEvent) {
  const { actor, user } = event;
  if (actor === undefined) return { who: user.username === 'system:anonymous' ? 'Someone unknown' : user.username, through: null };
  if (actor.kind === 'user') return { who: actor.user ?? 'owner', through: actor.token === undefined ? null : `on ${actor.token}` };
  if (actor.kind === 'factory') return { who: actorWords(actor), through: null };
  return { who: actor.agent ?? 'An agent', through: actor.run === undefined ? null : `from ${actor.run}` };
}

/** What each kind of definition is called before its name. */
const DEFINITIONS: Readonly<Record<string, string>> = { agents: 'The agent', skills: 'The skill', workflows: 'The workflow' };

/**
 * An edit made outside Nemia in a sentence's parts: the kind of definition it changed, its name, what happened to it, and the factory it
 * is in where it is not the factory itself. Who made it is known to nobody, so nothing says it.
 * @param edit The recorded edit.
 */
export function outsideSaid(edit: OutsideEdit) {
  const { resource, name, namespace } = edit.objectRef;
  return {
    what: DEFINITIONS[resource] ?? 'The factory',
    name: name ?? '',
    done: 'was changed outside Nemia',
    factory: namespace ?? null,
  };
}

/**
 * The entries by the day they were made or noticed, in the order they came, for a list that heads each day.
 * @param events The recorded entries, newest first.
 * @param timeZone The IANA time zone a day is told in, or undefined for the person's own.
 */
export function auditDays(events: readonly AuditEntry[], timeZone?: string) {
  const days = new Map<string, AuditEntry[]>();
  for (const event of events) {
    const day = dayKey(new Date(auditAt(event)), timeZone);
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return [...days].map(([day, made]) => ({ day, events: made }));
}
