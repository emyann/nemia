/**
 * The Event: one line of the feed served as an object, in the namespace of the factory it names, or in none for a daemon's and the
 * store's line that name no factory (cluster-scoped). It carries the line's fields as the feed says them — what it is about
 * (`involved`), the `reason` a machine selects on, its `type`, the `message` a person reads, whose deed it is (`source`) — and has no
 * `spec` or `status`, as Kubernetes' Event has none.
 *
 * Where it departs from Kubernetes' `core/v1` Event, on purpose:
 *
 * - `involved` {kind, name} for its involvedObject, the feed's own spelling: what it is about is a run, a step, a daemon, the store,
 *   a factory or a proposal, never an object of another apiVersion.
 * - `source` is a word (`EVENT_SOURCES`), not an EventSource {component, host}.
 * - `reason` is closed (`EVENT_REASONS`): a line whose reason this `nemia` does not know is served as `Unknown`.
 * - No count, firstTimestamp, lastTimestamp or series: each line is one occurrence, and folding repeats is the reader's.
 * - No eventTime: the line's `at` is `metadata.creationTimestamp`.
 * - Its `metadata.name` and its `resourceVersion` are the cursor of its line's row of the feed, opaque, the id the feed's stream sends it
 *   under: an id is never handed out again, so a name stays its line's. The feed keeps its newest lines, and the Event of one
 *   it dropped is NotFound.
 * - The fields the feed qualifies a reason with stay beside it: `waits`, `on` (what a `Waiting` line waits on), `via` (where an
 *   `AwaitingAnswer` line's answer is asked), and on a `ToolDenied` or a `ToolUnchecked` line the `call` refused and the step's `try`;
 *   and on an `Ungranted` line the `request`: the call no role granted.
 * - A lifecycle event (`LIFECYCLE_EVENTS`) says the version of its promise (`lifecycle`), and is served only to a `labelSelector` that
 *   names it.
 * - An Event is a pointer to the run, whose decision is the truth. Of a step that waits on a person it carries what a reader needs to
 *   choose what to read next: what stops it (`blockers`: why, whole, and the recommended fix by its name alone), and how many questions
 *   and how many other things it asks of them. It holds no question, and no command of a fix.
 *
 * Plain Schemas of JSON, as every object of this package is.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf, describedNumber } from './meta.ts';
import { Blocker } from './remedy.ts';
import { Decided } from './decided.ts';
import { Actor } from './token.ts';
import { ANSWER_VIA, EVENT_REASONS, EVENT_SOURCES, EVENT_TYPES, EVENT_WAITS, INVOLVED_KINDS, RESOURCE_VERBS, WAIT_ON } from './words.ts';
import { LIFECYCLE_VERSIONS } from './words-lifecycle.ts';

/**
 * What an Event is about: its kind, and its name — a run's id, `<run>/<step>`, a daemon's pid, `store`, a factory's or a proposal's name.
 */
export const EventInvolved = Schema.Struct({
  kind: Schema.Literals(INVOLVED_KINDS).annotate({
    description: 'What kind of thing the line is about: Run, Step, Daemon, Store, Factory or Proposal.',
  }),
  name: Schema.String.annotate({
    description: "Its name: a run's id, `<run>/<step>`, a daemon's pid, store, or a factory's or a proposal's name.",
  }),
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

/**
 * What blocks a waiting step, as an Event says it: the reason and message of its `Blocker`, and the name of the recommended way out. Never
 * the commands, nor whether they can be pressed: those are read off the run.
 */
export const EventBlocker = Schema.Struct({
  reason: Schema.optionalKey(
    Blocker.fields.reason.annotate({ description: 'Why it blocks, as a stable code; absent where no code was given.' }),
  ),
  message: Schema.String.annotate({ description: 'What went wrong, in words, whole: it may be several lines.' }),
  remedy: Schema.optionalKey(
    Schema.String.annotate({
      description: "The recommended fix, by its name alone; absent where none is known. The run's decision says how it is done.",
    }),
  ),
}).annotate({
  identifier: 'EventBlocker',
  description: 'What blocks a waiting step, as an Event says it: why, and the recommended fix by its name.',
});
export type EventBlocker = typeof EventBlocker.Type;

/** What blocks a waiting step, as a line of the feed and an Event carry it. */
export const eventBlockers = Schema.Array(EventBlocker).annotate({
  description:
    'What blocks a step that waits on a person, in the order of its checks, then what stops the step for itself; absent where nothing does, and on a line written before lines said it.',
});

/** How many questions a waiting step asks, as a line of the feed and an Event count them. */
export const eventQuestions = describedNumber(
  'How many questions a step that waits on a person asks, 0 for none; absent on any other line, and on one written before lines counted them.',
);

/** How many things to do a waiting step asks, as a line of the feed and an Event count them. */
export const eventToDo = describedNumber(
  'How many things only a person can do outside Nemia a step that waits on them still asks, 0 for none; absent on any other line, and on one written before lines counted them.',
);

/** A line of the feed, as an object. */
export const Event = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Event').annotate({ description: 'What the object is: an Event, one line of the feed.' }),
  metadata: ObjectMeta,
  involved: EventInvolved.annotate({
    description:
      "What the line is about: its kind (Run, Step, Daemon, Store, Factory, Proposal) and name, a run's id, `<run>/<step>`, a daemon's pid, store, or a factory's or a proposal's name.",
  }),
  reason: Schema.Literals(EVENT_REASONS).annotate({
    description: 'What happened, as a code a machine selects on; Unknown for a reason this version does not know.',
  }),
  lifecycle: Schema.optionalKey(
    Schema.Literals(LIFECYCLE_VERSIONS).annotate({
      description:
        'The version of the promise a lifecycle event is written under: its reason keeps its name and its meaning while the version stands. A list or a watch shows these events only where its labelSelector names them, lifecycle=v1 or the reason itself. Absent on any other event.',
    }),
  ),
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
    describedNumber(
      "The step's try the event is of, on a lifecycle event of a step, or the one the call was refused in, on a ToolDenied or a ToolUnchecked line; absent on any other.",
    ),
  ),
  blockers: Schema.optionalKey(eventBlockers),
  questions: Schema.optionalKey(eventQuestions),
  toDo: Schema.optionalKey(eventToDo),
  actor: Schema.optionalKey(Actor),
  decided: Schema.optionalKey(Decided),
  request: Schema.optionalKey(EventRequest),
});
export type Event = typeof Event.Type;

/** A page of the feed's events, in the order they were written. */
export const EventList = listOf('Event', Event);
export type EventList = typeof EventList.Type;
