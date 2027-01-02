/**
 * A feed line as an `Event` (from `objects`): the namespace it is served in (`eventNamespace`) and the reason it is served under
 * (`eventReason`), both proved by contracts/event.contract.ts, and the object itself (`eventOf`), named and versioned by
 * the cursor of its row in the feed (`feedCursorText`). A line read off the door is already upgraded to v1's fields (`upgraded`),
 * so a v0 line and
 * its v1 form come to one Event. A field the line holds that is no word of the Event's Schema — a newer writer's — is served as the
 * feed's table says of the served reason, or left out where the Schema lets it be. Pure.
 */
import {
  ANSWER_VIA,
  API_VERSION,
  CHECK_BLOCKS,
  DEFAULT_NAMESPACE,
  EVENT_SOURCES,
  EVENT_TYPES,
  EVENT_WAITS,
  type Event,
  EventBlocker,
  INVOLVED_KINDS,
  isConditionReason,
  LIFECYCLE_VERSIONS,
  WAIT_ON,
} from 'objects';
import type { EventNamespace, EventReason } from '../../contracts/event.contract.ts';
import {
  isFactoryLine,
  isProposalLine,
  isRunLine,
  isStoreLine,
  messageOf,
  REASON_CODES,
  sourceOf,
  typeOf,
  type FeedLine,
} from '../feed/index.ts';
import { feedCursorText } from '../feed/index.ts';

/**
 * The namespace an event is in: the factory its line names, `default` for a run's or a step's that names none, else none.
 * @param kind What the line is about.
 * @param factory The factory the line names, or undefined or empty where it names none.
 * @public
 */
export const eventNamespace: EventNamespace = (kind, factory) => {
  if (factory !== undefined && factory !== '') return factory;
  return kind === 'Run' || kind === 'Step' ? DEFAULT_NAMESPACE : undefined;
};

/**
 * The reason an event is served under: its line's, where it is one of `known`, else `Unknown`.
 * @param reason The reason the line says.
 * @param known The reasons an event is served under.
 * @public
 */
export const eventReason: EventReason = (reason, known) => (known.includes(reason) ? reason : 'Unknown');

/** Whether `word` is one of `words`, narrowed to them. */
const oneOf = <const W extends string>(words: readonly W[], word: unknown): word is W =>
  typeof word === 'string' && (words as readonly string[]).includes(word);

/** What a line is about: its `involved.kind` where it is a word of the Event's, else what the line's shape says it is. */
const kindOf = (line: FeedLine) => {
  const said = line.involved?.kind;
  if (oneOf(INVOLVED_KINDS, said)) return said;
  if (isRunLine(line)) return line.step === undefined ? 'Run' : 'Step';
  return isStoreLine(line) ? 'Store' : isFactoryLine(line) ? 'Factory' : isProposalLine(line) ? 'Proposal' : 'Daemon';
};

/** The name of what a line is about, as `involvedOf` reads it. */
const nameOf = (line: FeedLine) =>
  line.involved?.name ??
  (isRunLine(line)
    ? line.step === undefined
      ? line.run
      : `${line.run}/${line.step}`
    : isStoreLine(line)
      ? line.store
      : isFactoryLine(line)
        ? line.factory
        : isProposalLine(line)
          ? line.proposal
          : String(line.daemon));

/** The labels a line carries, only those with a string value, or none where it carries none. */
const labelsOf = (line: FeedLine) => {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(line.labels ?? {})) if (typeof value === 'string') out[key] = value;
  return Object.keys(out).length > 0 ? out : undefined;
};

/** One blocker of a line, as the Event serves it: whole, its reason left out where it is no code of the Schema's. */
const blockerOf = ({ reason, message, remedy }: EventBlocker) =>
  ({
    ...(oneOf(CHECK_BLOCKS, reason) || isConditionReason(reason) ? { reason } : {}),
    message,
    ...(remedy === undefined ? {} : { remedy }),
  }) satisfies EventBlocker;

/** What a line says of a wait on a person, as the Event serves it: what blocks the step, and its two counts, each where the line has it. */
const askedOf = ({ blockers, questions, toDo }: FeedLine) => ({
  ...(blockers !== undefined ? { blockers: blockers.map(blockerOf) } : {}),
  ...(questions !== undefined ? { questions } : {}),
  ...(toDo !== undefined ? { toDo } : {}),
});

/** Who acted, on a person's act, and whose decision they say an answer was, as the Event serves them: each where the line has it. */
const answeredBy = (line: FeedLine) => ({
  ...('actor' in line && line.actor !== undefined ? { actor: line.actor } : {}),
  ...('decided' in line && line.decided !== undefined ? { decided: line.decided } : {}),
});

/**
 * The line `line`, the row `id` of the feed, as an Event: who acted (`actor`) carried where the line says, a person's act's, and
 * whose decision an answer was (`decided`) where they said. Its name and
 * its `resourceVersion` are the cursor of its row (`feedCursorText`). A lifecycle event says the version of its promise (`lifecycle`).
 * @param line The feed's line.
 * @param id The id of the feed's row the line is.
 */
export const eventOf = (line: FeedLine, id: number) => {
  const labels = labelsOf(line);
  const kind = kindOf(line);
  const namespace = eventNamespace(kind, labels?.factory);
  const served = eventReason(line.reason ?? 'Unknown', REASON_CODES);
  const reason = oneOf(REASON_CODES, served) ? served : 'Unknown';
  return {
    apiVersion: API_VERSION,
    kind: 'Event',
    metadata: {
      name: feedCursorText(id),
      ...(namespace !== undefined ? { namespace } : {}),
      ...(labels !== undefined ? { labels } : {}),
      creationTimestamp: line.at,
      resourceVersion: feedCursorText(id),
    },
    involved: { kind, name: nameOf(line) },
    reason,
    ...(oneOf(LIFECYCLE_VERSIONS, line.lifecycle) ? { lifecycle: line.lifecycle } : {}),
    type: oneOf(EVENT_TYPES, line.type) ? line.type : typeOf(reason),
    message: line.message ?? messageOf({ word: line.word, ...(line.note !== undefined ? { note: line.note } : {}) }),
    source: oneOf(EVENT_SOURCES, line.source) ? line.source : sourceOf(reason),
    ...(oneOf(EVENT_WAITS, line.waits) ? { waits: line.waits } : {}),
    ...(oneOf(WAIT_ON, line.on) ? { on: line.on } : {}),
    ...(oneOf(ANSWER_VIA, line.via) ? { via: line.via } : {}),
    ...(line.call !== undefined ? { call: line.call } : {}),
    ...(line.try !== undefined ? { try: line.try } : {}),
    ...askedOf(line),
    ...(line.request !== undefined ? { request: line.request } : {}),
    ...answeredBy(line),
  } satisfies Event;
};
