/**
 * The Event: one line of the feed served as an object, in the namespace of the factory it names, or in none for a daemon's and the
 * store's line that name no factory (cluster-scoped). It carries the line's fields as the feed says them — what it is about
 * (`involved`), the `reason` a machine selects on, its `type`, the `message` a person reads, whose deed it is (`source`) — and has no
 * `spec` or `status`, as Kubernetes' Event has none.
 *
 * Where it departs from Kubernetes' `core/v1` Event, on purpose:
 *
 * - `involved` {kind, name} for its involvedObject, the feed's own spelling: what it is about is a run, a step, a daemon or the store,
 *   never an object of another apiVersion.
 * - `source` is a word (`EVENT_SOURCES`), not an EventSource {component, host}.
 * - `reason` is closed (`EVENT_REASONS`): a line whose reason this `nemia` does not know is served as `Unknown`.
 * - No count, firstTimestamp, lastTimestamp or series: each line is one occurrence, and folding repeats is the reader's.
 * - No eventTime: the line's `at` is `metadata.creationTimestamp`.
 * - Its `metadata.name` and its `resourceVersion` are the cursor of its line's row of the feed, opaque, the id the feed's stream sends it
 *   under: the feed only grows, so a name stays its line's.
 * - The fields the feed qualifies a reason with stay beside it: `waits`, `on` (what a `Waiting` line waits on), `via` (where an
 *   `AwaitingAnswer` line's answer is asked), and on a `ToolDenied` or a `ToolUnchecked` line the `call` refused and the step's `try`;
 *   and on an `Ungranted` line the `request`: the call no role granted.
 *
 * Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf, describedNumber } from './meta.ts';
import { Actor } from './token.ts';
import { ANSWER_VIA, EVENT_REASONS, EVENT_SOURCES, EVENT_TYPES, EVENT_WAITS, INVOLVED_KINDS, RESOURCE_VERBS, WAIT_ON } from './words.ts';

/** What an Event is about: its kind, and its name — a run's id, `<run>/<step>`, a daemon's pid, or `store`. */
export const EventInvolved = Schema.Struct({
  kind: Schema.Literals(INVOLVED_KINDS).annotate({
    description: 'What kind of thing the line is about: Run, Step, Daemon, Store or Factory.',
  }),
  name: Schema.String.annotate({ description: "Its name: a run's id, `<run>/<step>`, a daemon's pid, or store." }),
});
export type EventInvolved = typeof EventInvolved.Type;

/** The call an Ungranted Event is of: who made it and the request the api answered, in Kubernetes' request attributes. */
export const EventRequest = Schema.Struct({
  subject: Schema.Struct({
    kind: Schema.Literals(['Agent', 'Step', 'Program']).annotate({
      description: 'What the caller was minted for: an agent, a step or a program.',
    }),
    name: Schema.String.annotate({ description: "The caller's name: an agent's, a step's or a program's." }),
  }).annotate({ description: 'Who made the call.' }),
  verb: Schema.Literals(RESOURCE_VERBS).annotate({ description: 'The verb the request asked.' }),
  resource: Schema.String.annotate({ description: 'The resource the request reached, as a rule names it: a plural.' }),
  subresource: Schema.NullOr(Schema.String).annotate({ description: 'The sub-resource it reached; null where none.' }),
  name: Schema.NullOr(Schema.String).annotate({ description: 'The name it reached; null where a list or a create.' }),
  factory: Schema.NullOr(Schema.String).annotate({ description: 'The factory it acted in; null where none.' }),
  command: Schema.NullOr(Schema.String).annotate({
    description: "The command the endpoint serves, in the person's words; null where none.",
  }),
}).annotate({ description: 'The call no role granted, on an Ungranted line.' });
export type EventRequest = typeof EventRequest.Type;

/** A line of the feed, as an object. */
export const Event = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Event').annotate({ description: 'What the object is: an Event, one line of the feed.' }),
  metadata: ObjectMeta,
  involved: EventInvolved.annotate({
    description:
      "What the line is about: its kind (Run, Step, Daemon, Store, Factory) and name, a run's id, `<run>/<step>`, a daemon's pid, or store.",
  }),
  reason: Schema.Literals(EVENT_REASONS).annotate({
    description: 'What happened, as a code a machine selects on; Unknown for a reason this version does not know.',
  }),
  type: Schema.Literals(EVENT_TYPES).annotate({
    description: 'How serious it is: Normal for routine news, Warning for something gone wrong.',
  }),
  message: Schema.String.annotate({ description: 'What happened, in the words a person reads.' }),
  source: Schema.Literals(EVENT_SOURCES).annotate({
    description: "Whose deed it is: the tick's judgement, the runtime's journal, a person's verb, or a daemon that took the store.",
  }),
  waits: Schema.optionalKey(
    Schema.Literals(EVENT_WAITS).annotate({ description: 'Who the line waits on, where it waits on someone: a person. Absent otherwise.' }),
  ),
  on: Schema.optionalKey(
    Schema.Literals(WAIT_ON).annotate({
      description:
        "What a Waiting line waits on: run (other runs), limit (the limit on runs in flight), base (the base branch, while another run lands there), pause (the store's pause), hold (a hold only a person lifts) or setup (what must be ready before the step starts). Absent on any other line.",
    }),
  ),
  via: Schema.optionalKey(
    Schema.Literals(ANSWER_VIA).annotate({
      description: "Where an AwaitingAnswer line's answer is asked: session or closeout. Absent on any other line.",
    }),
  ),
  call: Schema.optionalKey(
    Schema.String.annotate({ description: 'The call refused, on a ToolDenied or a ToolUnchecked line; absent on any other.' }),
  ),
  try: Schema.optionalKey(
    describedNumber("The step's try the call was refused in, on a ToolDenied or a ToolUnchecked line; absent on any other."),
  ),
  actor: Schema.optionalKey(Actor),
  request: Schema.optionalKey(EventRequest),
});
export type Event = typeof Event.Type;

/** A page of the feed's events, in the order they were written. */
export const EventList = listOf('Event', Event);
export type EventList = typeof EventList.Type;
