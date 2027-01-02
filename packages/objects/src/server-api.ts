/**
 * The group of the server and the machine (`ServerGroup`), added to the one `Api` (`api.ts`) beside the objects: whether the api answers
 * and what it runs, what the repository offers a step, your store, the floor's gauges (the run slots, the passes, the series, the metrics,
 * the daemon and its log, the quota), the store's pause read, put and lifted and its timeout read and set, the machine's wall read and the
 * person's word that sessions run bare given and taken back, the flow numbers, and the feed followed as server-sent events. None of them
 * is a kind, so discovery lists none (`resourcesOf` skips a group no kind has).
 *
 * Each answer is a plain Schema of JSON here. Where an answer holds a deep part another reader owns — a pass's phases, a group of the flow
 * numbers — the part is said as JSON (`Schema.Unknown`) and its own reader types it; every key at the top is declared,
 * since a key a Schema does not declare is not encoded.
 */
import { Schema } from 'effect';
import { Decided } from './decided.ts';
import { Actor } from './token.ts';
import { describedNumber, describedOne } from './meta.ts';
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { BadRequest, Conflict, Forbidden, InternalError, Invalid, NotFound } from './api-errors.ts';
import { DRY_RUN_ALL } from './commands-flags.ts';
import { DAEMON_LOG_PAGE } from './reads.ts';
import { HarnessModels } from './models.ts';
import { Milestones } from './milestones.ts';
import { StorageScan, StoreStorage } from './storage.ts';
import { UpgradesRead } from './upgrade.ts';
import { Ceilings, Daemon, Metrics, PassesRead, Quota, SeriesRead } from './server-machine.ts';
import {
  DAEMON_LOG_SOURCES,
  FEED_LINE_EVENTS,
  type FeedStreamEventName,
  FINISHING_KINDS,
  INTERRUPT_KINDS,
  STATS_BY,
  STATS_VIEWS,
  WALL_STATES,
} from './words.ts';
import {
  StatsAgents,
  StatsChecks,
  StatsFactories,
  StatsHeadlineView,
  StatsIdle,
  StatsOverview,
  StatsSkills,
  StatsSteps,
  statsSessions,
} from './stats-views.ts';
import { SubscriptionScope } from './subscription.ts';
import { SessionReleaseSchema } from './run.ts';
import { Event, eventBlockers, eventQuestions, eventToDo } from './event.ts';
import { WallFixes } from './wall.ts';

export {
  Ceilings,
  Daemon,
  HeldRun,
  MetricRead,
  Metrics,
  PassCost,
  PassesRead,
  Quota,
  QuotaWindow,
  RecentPass,
  SeriesPoint,
  SeriesRead,
} from './server-machine.ts';

/** A part of an answer said as JSON, typed by its own reader, and what it holds. */
const Json = (description: string) => describedOne(Schema.Unknown, description);

/** A text that may be absent from the record it is read from: null. */
const OrNull = <S extends Schema.Top>(s: S, description: string) => Schema.NullOr(s).annotate({ description });

/** `GET /api/health`: the api answers. */
export const Health = Schema.Struct({
  ok: Schema.Literal(true).annotate({ description: 'That the api answers: always true.' }),
  release: Schema.optionalKey(Schema.String.annotate({ description: 'The version the api runs, where it knows it.' })),
});
export type Health = typeof Health.Type;

/** Where the code runs from: the two words a session's release says (`SessionRelease`, run.ts). */
const ReleaseKind = Schema.Literals([
  SessionReleaseSchema.members[0].fields.kind.literal,
  SessionReleaseSchema.members[1].fields.kind.literal,
]);

/** The code the api runs, as the lease records it: the repository's working copy's folder, or an install's folder, tag and commit. */
export const Release = Schema.Struct({
  kind: ReleaseKind.annotate({ description: 'Where the code runs from: the repository, a working copy, or an install.' }),
  root: Schema.String.annotate({ description: "The folder it runs from: the working copy's, or the install's." }),
  tag: Schema.optionalKey(Schema.String.annotate({ description: "The install's release tag; absent for a working copy." })),
  commit: Schema.optionalKey(Schema.String.annotate({ description: "The install's commit; absent for a working copy." })),
});
export type Release = typeof Release.Type;

/**
 * The newest release the daemon's release check last read (`$WF_ROOT/releases/latest.json`): its version, whether it is newer than
 * the one the api runs, its tag (what `POST /api/upgrades` takes), and the address of its notes where the release publishes one
 * (`notes` in its `latest.json`). Absent where no check has read one: code run from a repository, a store whose check is off, or one
 * not yet made.
 */
export const LatestRelease = Schema.Struct({
  version: Schema.String.annotate({ description: "The newest release's version." }),
  newer: Schema.Boolean.annotate({ description: 'Whether it is newer than the version the api runs.' }),
  tag: Schema.optionalKey(Schema.String.annotate({ description: 'Its tag, which `POST /api/upgrades` takes.' })),
  notes: Schema.optionalKey(Schema.String.annotate({ description: 'The address of its notes, where the release publishes one.' })),
}).annotate({ description: 'The newest release the daemon last read: its version, whether it is newer, its tag and its notes.' });
export type LatestRelease = typeof LatestRelease.Type;

/**
 * `GET /api/server?include=version`: the release's version (the root package.json's), the code the api runs, and the newest release the
 * daemon
 * knows of (`latest`), which the board and `nemia version` say when it is newer.
 */
export const VersionAnswer = Schema.Struct({
  version: Schema.String.annotate({ description: "The release's version, the root package.json's." }),
  release: Release.annotate({ description: 'The code the api runs, as the lease records it.' }),
  latest: Schema.optionalKey(LatestRelease),
});
export type VersionAnswer = typeof VersionAnswer.Type;

/** `GET /api/server?include=store`: your store's folders, the line that files a factory in it and the line that turns Nemia on. */
export const YourStore = Schema.Struct({
  workflows: Schema.String.annotate({ description: "The folder of the store's workflows." }),
  agents: Schema.String.annotate({ description: "The folder of the store's agents." }),
  skills: Schema.String.annotate({ description: "The folder of the store's skills." }),
  fileFactory: Schema.String.annotate({ description: 'The line that files a factory in the store.' }),
  turnOnNemia: Schema.String.annotate({ description: 'The line that turns Nemia on.' }),
});
export type YourStore = typeof YourStore.Type;

/** The store's pause: since when, by whom, why, and the timeout it parks sessions within. */
export const Pause = Schema.Struct({
  at: Schema.String.annotate({ description: 'Since when the store is paused, as an ISO 8601 time.' }),
  by: Schema.String.annotate({ description: 'Who paused it.' }),
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why it was paused; absent where none was said.' })),
  timeoutMs: Schema.optionalKey(
    describedNumber('How long a call in flight is given to finish, in milliseconds; absent where the store timeout applies.'),
  ),
  actor: Schema.optionalKey(Actor),
}).annotate({ description: "The store's pause: since when, by whom, why, and the timeout it parks sessions within." });
export type Pause = typeof Pause.Type;

/** A step of a run, as the pause names one. */
const RunStep = {
  run: Schema.String.annotate({ description: "The run's id." }),
  step: Schema.String.annotate({ description: "The run's step." }),
};

/** A task a pause at once would cut, or cut: its run, its step, a session or a check, and its task. */
export const Interrupt = Schema.Struct({
  ...RunStep,
  kind: Schema.Literals(INTERRUPT_KINDS).annotate({ description: "What the task is: a step's session or its check." }),
  taskId: Schema.String.annotate({ description: "The task's id." }),
}).annotate({ description: 'A task a pause at once would cut, or cut: its run, its step, its kind and its id.' });
export type Interrupt = typeof Interrupt.Type;

/**
 * `GET /api/pause`: the store's pause or null; each task still finishing under it; and each session it parked at a tool call's end; and
 * each check it holds.
 */
export const Paused = Schema.Struct({
  pause: OrNull(Pause, "The store's pause; null where it is not paused."),
  finishing: Schema.Array(
    Schema.Struct({
      ...RunStep,
      kind: Schema.Literals(FINISHING_KINDS).annotate({ description: 'What is finishing: a session or a check.' }),
      stopping: Schema.optionalKey(Schema.Literal(true).annotate({ description: 'True where it is being stopped; absent otherwise.' })),
      resumed: Schema.optionalKey(Schema.Literal(true).annotate({ description: 'True where it was resumed; absent otherwise.' })),
      calling: Schema.optionalKey(Schema.String.annotate({ description: 'The tool call it waits on; absent where none.' })),
    }),
  ).annotate({ description: 'Each task still finishing under the pause.' }),
  parked: Schema.Array(
    Schema.Struct({
      ...RunStep,
      after: Schema.optionalKey(Schema.String.annotate({ description: 'The tool call it was parked after; absent where none.' })),
      cut: Schema.optionalKey(Schema.String.annotate({ description: 'The tool call that was cut; absent where none.' })),
    }),
  ).annotate({ description: "Each session the pause parked at a tool call's end." }),
  held: Schema.Array(Schema.Struct(RunStep)).annotate({ description: 'Each check the pause holds.' }),
});
export type Paused = typeof Paused.Type;

/** `GET /api/pause?include=now`: what a pause at once would cut, each task at work, and the sentence of what that costs. */
export const PauseNowRead = Schema.Struct({
  interrupts: Schema.Array(Interrupt).annotate({ description: 'Each task a pause at once would cut.' }),
  cost: Schema.String.annotate({ description: 'The sentence of what that costs.' }),
});
export type PauseNowRead = typeof PauseNowRead.Type;

/**
 * `POST /api/pause`'s body, `nemia pause`'s flags: why, by whom, how long a call in flight is given (`"15m"`; the store's timeout where
 * left out), and `now`, which pauses at once. Each kept as the text it was sent as, so a wrong one is refused in the package's words, a
 * 422.
 */
export const PauseWrite = Schema.Struct({
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why to pause.' })),
  by: Schema.optionalKey(Schema.String.annotate({ description: 'Who pauses.' })),
  timeout: Schema.optionalKey(
    Schema.String.annotate({ description: 'How long a call in flight is given, as 15m; the store timeout where left out.' }),
  ),
  now: Schema.optionalKey(Schema.Boolean.annotate({ description: 'Whether to pause at once, cutting what is at work.' })),
});
export type PauseWrite = typeof PauseWrite.Type;

/** What `POST /api/pause` answers: the pause put; with `now`, the pause and what it cut (`interrupted`) and left (`skipped`). */
export const PauseAnswer = Schema.Union([
  Schema.Struct({
    pause: Pause,
    kept: Schema.Boolean.annotate({ description: 'Whether an earlier pause was kept, which this call left as it was.' }),
    interrupted: Schema.Array(Interrupt).annotate({ description: 'The tasks the pause at once cut.' }),
    skipped: Schema.Array(Interrupt).annotate({ description: 'The tasks it left, which a pause at once does not cut.' }),
  }),
  Schema.Struct({ pause: Pause }),
]);
export type PauseAnswer = typeof PauseAnswer.Type;

/** What `DELETE /api/pause` answers: the pause lifted. */
export const Resumed = Schema.Struct({ pause: Pause });
export type Resumed = typeof Resumed.Type;

/** The store's pause timeout in force: its milliseconds, whether the store's file set it, and since when where it says. */
export const PauseTimeout = Schema.Struct({
  ms: describedNumber('The timeout in milliseconds.'),
  set: Schema.Boolean.annotate({ description: "Whether the store's file set it; false for the default." }),
  at: Schema.optionalKey(Schema.String.annotate({ description: 'When it was set, where the file says.' })),
});
export type PauseTimeout = typeof PauseTimeout.Type;

/**
 * What `GET` and `PUT /api/pause/timeout` answer, as `nemia pause-timeout` does: the timeout in force, and whether this call wrote it.
 */
export const PauseTimeoutAnswer = Schema.Struct({
  timeout: PauseTimeout.annotate({
    description: 'The pause timeout in force: what each later pause, restart and upgrade gives a call in flight to finish.',
  }),
  wrote: Schema.Boolean.annotate({ description: 'Whether this call wrote it (PUT); false for a read.' }),
}).annotate({
  identifier: 'PauseTimeoutAnswer',
  description: "The store's pause timeout, as set or by default, and whether this call wrote it.",
});
export type PauseTimeoutAnswer = typeof PauseTimeoutAnswer.Type;

/**
 * `PUT /api/pause/timeout`'s body, `nemia pause-timeout <d>`'s duration: digits and s, m or h, from 1s to 23h (`"10m"`), kept as the text
 * it was sent as, so a wrong one is refused in the package's words, a 422.
 */
export const PauseTimeoutWrite = Schema.Struct({
  timeout: Schema.String.annotate({
    description: 'The new timeout (`nemia pause-timeout <d>`): digits and s, m or h, from 1s to 23h, as 10m.',
  }),
}).annotate({ identifier: 'PauseTimeoutWrite' });
export type PauseTimeoutWrite = typeof PauseTimeoutWrite.Type;

/** `POST /api/strays/prune`'s body: the strays to remove, or none given to list them. */
export const StraysPrune = Schema.Struct({
  paths: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description: 'Those to remove, each by its path as the list gives it. Left out, all are listed and nothing is removed.',
    }),
  ),
}).annotate({ identifier: 'StraysPrune' });
export type StraysPrune = typeof StraysPrune.Type;

/** What `POST /api/strays/prune` answers: each stray found, or of those asked, when it goes and whether it was removed. */
export const StraysPruned = Schema.Struct({
  strays: Schema.Array(
    Schema.Struct({
      path: Schema.String.annotate({ description: "Where it is, from the store's root." }),
      bytes: describedNumber('What it holds, in bytes; 0 where it was not read.'),
      repository: Schema.Boolean.annotate({ description: 'Whether a git repository is in it, which Nemia never removes.' }),
      goesAt: Schema.optionalKey(
        Schema.String.annotate({ description: 'When Nemia removes it by itself, as an ISO 8601 time; absent where it waits on a person.' }),
      ),
      removed: Schema.Boolean.annotate({ description: 'Whether this call removed it.' }),
    }),
  ).annotate({ description: 'Each file or folder no run, card or proposal names that Nemia found; of those asked for, where any were.' }),
}).annotate({ identifier: 'StraysPruned', description: 'The files and folders no run, card or proposal names that Nemia found.' });
export type StraysPruned = typeof StraysPruned.Type;

/** A person's word that the store's sessions may run with no wall: since when, whose, and why. */
export const BareAllowed = Schema.Struct({
  at: Schema.String.annotate({ description: 'Since when sessions may run with no wall, as an ISO 8601 time.' }),
  by: Schema.String.annotate({ description: 'The user who allowed it.' }),
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why they allowed it; absent where they did not say.' })),
  actor: Schema.optionalKey(Actor),
}).annotate({
  identifier: 'BareAllowed',
  description: "A person's word that the store's sessions may run with no wall: since when, whose, and why.",
});
export type BareAllowed = typeof BareAllowed.Type;

/** What `GET /api/wall` and the two writes of `/api/wall/bare` answer: whether the machine walls its sessions, and the person's word. */
export const Wall = Schema.Struct({
  state: Schema.Literals(WALL_STATES).annotate({ description: 'Whether this machine runs each session inside a wall, or cannot.' }),
  message: Schema.String.annotate({ description: 'What the machine lacks to make a wall, or that it makes one.' }),
  fixes: WallFixes.annotate({ description: 'The commands that let the machine make a wall; empty where it does, or where none would.' }),
  bare: OrNull(BareAllowed, "The person's word that sessions may run with no wall; null where none stands."),
}).annotate({
  identifier: 'Wall',
  description: "Whether this machine walls its sessions, what it lacks, and the person's word that they may run with no wall.",
});
export type Wall = typeof Wall.Type;

/** `PUT /api/wall/bare`'s body, `nemia bare allow`'s `--why`. */
export const BareWrite = Schema.Struct({
  why: Schema.optionalKey(Schema.String.annotate({ description: 'Why sessions may run with no wall.' })),
}).annotate({ identifier: 'BareWrite' });
export type BareWrite = typeof BareWrite.Type;

/**
 * `GET /api/stats`' query: `view` what it answers, `from` and `to` UTC days, `by` what the rows go by, and the facts kept by `agent`,
 * `step`, `workflow`,
 * `ofFactory` and `ofRepo` (named so beside `factory` and `repo`, which name the place every route is answered in). Each kept as the text
 * it was sent as, refused in the package's words, a 422. `labelSelector`, a label query given once or again (`nemia stats -l`), the runs
 * whose labels one of them takes; the api reads its former key off the request beside it, the retired spelling this table holds no
 * field of.
 */
export const StatsQuery = {
  view: Schema.optionalKey(
    Schema.Literals(STATS_VIEWS).annotate({
      description:
        'What to answer: all (the default, the whole read with its tallies), headline, factories (every factory side by side and the machine), or one tab of the Stats page: overview, steps, agents, skills or checks; or idle, how long each factory sat idle and why, which only a factory filters. Only all takes by and tally.',
    }),
  ),
  from: Schema.optionalKey(Schema.String.annotate({ description: 'The first UTC day of the range, as YYYY-MM-DD.' })),
  to: Schema.optionalKey(Schema.String.annotate({ description: 'The last UTC day of the range, as YYYY-MM-DD.' })),
  by: Schema.optionalKey(Schema.String.annotate({ description: 'What the rows go by: agent, step, factory, workflow or repo.' })),
  tally: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'A tally key to answer whole, such as workedOut.topic: every value of it, where each other key keeps its 10 most counted.',
    }),
  ),
  agent: Schema.optionalKey(Schema.String.annotate({ description: 'Keep the facts of this agent.' })),
  step: Schema.optionalKey(Schema.String.annotate({ description: 'Keep the facts of this step.' })),
  workflow: Schema.optionalKey(Schema.String.annotate({ description: 'Keep the facts of this workflow.' })),
  ofFactory: Schema.optionalKey(Schema.String.annotate({ description: 'Keep the facts of this factory.' })),
  ofRepo: Schema.optionalKey(Schema.String.annotate({ description: 'Keep the facts of this repository.' })),
  labelSelector: Schema.optionalKey(
    Schema.Union([Schema.String, Schema.Array(Schema.String)]).annotate({
      description: 'A label query, given once or again: keep the runs whose labels one of them takes.',
    }),
  ),
};

/**
 * `GET /api/stats` with `view` all: the flow numbers of every run in the store, as `nemia stats --json` prints them — the range, what
 * the rows go by, the filters, every run's group and each group's, the long-lived sessions, the runs that did not read, and the system's
 * health over the range. A group is read by the board's own reader.
 */
export const StatsAll = Schema.Struct({
  view: Schema.Literal('all').annotate({ description: 'The view this answer is of: the whole read.' }),
  from: OrNull(Schema.String, 'The first day of the range, as YYYY-MM-DD; null where it has none.'),
  to: Schema.String.annotate({ description: 'The last day of the range, as YYYY-MM-DD.' }),
  by: OrNull(Schema.Literals(STATS_BY), 'What the rows go by; null where they go by nothing.'),
  tally: OrNull(Schema.String, 'The tally key answered whole; null where each key keeps its 10 most counted values.'),
  filters: Schema.Record(Schema.String, Schema.String).annotate({
    description: 'The filters the facts were kept by, each a name and its value.',
  }),
  all: Json("Every run's group: its headline, days, steps, tiles, marks, tallies, as the board reads it."),
  groups: Schema.Array(Schema.Unknown).annotate({
    description: 'Each group of runs the rows go by, under its key, as the board reads it.',
  }),
  sessions: statsSessions,
  unreadable: Schema.Array(Schema.String).annotate({ description: 'The ids of the runs that did not read.' }),
  health: Json("The system's health over the range: a pass's time, the store, the queue, the load and the quota windows."),
});
export type StatsAll = typeof StatsAll.Type;

/** `GET /api/stats`' answer: the whole read, or one view of it, told apart by `view`. */
export const Stats = Schema.Union([
  StatsAll,
  StatsHeadlineView,
  StatsFactories,
  StatsOverview,
  StatsSteps,
  StatsAgents,
  StatsSkills,
  StatsChecks,
  StatsIdle,
]).annotate({
  description:
    "The answer of the view asked: the whole read (all), the headline, every factory side by side and the machine (factories), or a tab's overview, steps, agents, skills or checks.",
});
export type Stats = typeof Stats.Type;

/**
 * `POST /api/subscriptions/:name`'s body, `nemia apply -f subscription.yaml`'s task and flags: the long-lived task told, the
 * selectors of the lines that
 * wake it (`-l`; waits=person where left out), the minutes a digest waits (60), and the agent whose bindings scope the lines (`agent`):
 * only a factory a binding naming it reaches is told.
 */
export const SubscriptionWrite = Schema.Struct({
  task: Schema.String.annotate({ description: 'The task told to the long-lived session when a line wakes it.' }),
  selectors: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({ description: 'The selectors of the lines that wake it; waits=person where left out.' }),
  ),
  digestEvery: Schema.optionalKey(describedNumber('The minutes a digest waits; 60 where left out.')),
  agent: Schema.optionalKey(
    Schema.String.annotate({ description: 'The agent whose bindings scope the lines it is told; absent where not given.' }),
  ),
});
export type SubscriptionWrite = typeof SubscriptionWrite.Type;

/**
 * What `POST /api/subscriptions/:name` answers: the subscription put under its name, its news from the feed's cursor `from`; and `hints`,
 * a sentence for each former word one of its selectors still says, naming what it says now (none where none does; left out by an older
 * api).
 */
export const Subscribed = Schema.Struct({
  name: Schema.String.annotate({ description: 'The name the subscription is put under.' }),
  subscription: Schema.Struct({
    task: Schema.String.annotate({ description: 'The task told when a line wakes it.' }),
    selectors: Schema.Array(Schema.String).annotate({ description: 'The selectors of the lines that wake it.' }),
    digestEvery: describedNumber('The minutes a digest waits.'),
    from: Schema.String.annotate({ description: 'The cursor of the feed its news starts from: opaque, as a read printed it.' }),
    scope: Schema.optionalKey(SubscriptionScope.annotate({ description: 'Whose lines it is told by binding; absent where not given.' })),
  }).annotate({ description: 'The subscription put: its task, selectors, digest wait, where its news starts and its scope.' }),
  hints: Schema.optionalKey(
    Schema.Array(Schema.String).annotate({
      description:
        'A sentence for each former word one of its selectors still says, naming what it says now; empty where none does; left out by an older api.',
    }),
  ),
});
export type Subscribed = typeof Subscribed.Type;

/** What `DELETE /api/subscriptions/:name` answers: the name taken away. */
export const Unsubscribed = Schema.Struct({ name: Schema.String.annotate({ description: 'The name of the subscription taken away.' }) });
export type Unsubscribed = typeof Unsubscribed.Type;

/**
 * A line of the feed as its stream sends it, the data of a `store`, `daemon`, `factory`, `proposal`, `step`, `removed` and `run` event:
 * the fields a reader says it by — its time and word; the run and step, the store, the factory, the proposal or the daemon it is about; its
 * note, and who paused the store and why — and every other key the line carries kept as written, so a reader that prints the line whole
 * loses none. The fields are named in the order the feed writes them, before every other key, so the line encodes to the bytes it was
 * written as.
 */
export const FeedStreamLine = Schema.StructWithRest(
  Schema.Struct({
    at: Schema.String.annotate({ description: 'When the line was written, an ISO time.' }),
    run: Schema.optionalKey(Schema.String.annotate({ description: "The run's id, on a run's and a step's line." })),
    step: Schema.optionalKey(Schema.String.annotate({ description: "The step's name, on a step's line." })),
    store: Schema.optionalKey(Schema.String.annotate({ description: "store, on the store's line." })),
    factory: Schema.optionalKey(Schema.String.annotate({ description: "The factory's name, on a factory's line." })),
    proposal: Schema.optionalKey(Schema.String.annotate({ description: "The proposal's name, on a proposal's line." })),
    daemon: Schema.optionalKey(describedNumber("The daemon's pid, on a daemon's line.")),
    word: Schema.String.annotate({ description: 'What happened, as the tick said it.' }),
    note: Schema.optionalKey(Schema.String.annotate({ description: 'What the word is qualified with, where it is.' })),
    by: Schema.optionalKey(Schema.String.annotate({ description: "Who paused the store, on the store's line that says so." })),
    why: Schema.optionalKey(Schema.String.annotate({ description: "Why the store was paused, on the store's line that says so." })),
    blockers: Schema.optionalKey(eventBlockers),
    questions: Schema.optionalKey(eventQuestions),
    toDo: Schema.optionalKey(eventToDo),
    decided: Schema.optionalKey(Decided),
  }),
  [Schema.Record(Schema.String, describedOne(Schema.Unknown, 'Another key of the line, kept as the feed wrote it.'))],
).annotate({ description: 'A line of the feed, every key it carries kept as written.' });
export type FeedStreamLine = typeof FeedStreamLine.Type;

/** A `hint` event's data: the sentence a person reads of a labelSelector that names a former word. */
export const FeedStreamHint = Schema.Struct({
  message: Schema.String.annotate({ description: 'The hint, naming what the labelSelector says now.' }),
}).annotate({ description: 'A hint of a labelSelector that names a former word.' });
export type FeedStreamHint = typeof FeedStreamHint.Type;

/** An `unreadable` event's data: why a read of the feed failed, and whether the stream reads again or ends. */
export const FeedStreamUnreadable = Schema.Struct({
  error: Schema.String.annotate({ description: 'Why the read failed.' }),
  retrying: Schema.Boolean.annotate({
    description: 'Whether the stream reads again on its next beat (true) or ends (false).',
  }),
}).annotate({ description: 'A read of the feed that failed.' });
export type FeedStreamUnreadable = typeof FeedStreamUnreadable.Type;

/** An `asked` event's data: the run a person asked something of. */
export const FeedStreamAsked = Schema.Struct({
  run: Schema.String.annotate({ description: "The run's id: read it again, its step carries the ask (`pendingAsk`)." }),
}).annotate({ description: "A person's ask of a run, said before the run picks it up." });
export type FeedStreamAsked = typeof FeedStreamAsked.Type;

/** An `expired` event's data: why the cursor was not read from, and that the stream starts again from the feed's end. */
export const FeedStreamExpired = Schema.Struct({
  message: Schema.String.annotate({
    description:
      "Why the cursor expired (it is older than the lines the feed keeps, or of a feed that is gone), and that the stream starts again from the feed's end.",
  }),
}).annotate({ description: 'A cursor the stream could not read from.' });
export type FeedStreamExpired = typeof FeedStreamExpired.Type;

/** The cursor an EventSource sends back as Last-Event-ID, on a line and a bookmark: opaque, passed back as it was given. */
const feedCursorId = Schema.String.annotate({
  description: 'The cursor an EventSource sends back as Last-Event-ID: opaque, passed back as it was given.',
});

/** An event whose data is the JSON of `data`, with no id. */
const feedSaid = <E extends FeedStreamEventName, D extends Schema.Top>(event: E, data: D, said: string) =>
  Schema.Struct({
    event: Schema.Literal(event).annotate({ description: "The event's name." }),
    data: Schema.fromJsonString(data).pipe(Schema.annotateEncoded({ description: said })),
  });

/**
 * One event of the feed's stream, by its name (`FEED_STREAM_EVENTS`), its data the JSON of what it says: a line as the feed wrote it
 * (`FeedStreamLine`) with its id the cursor after it; a person's ask of a run (`FeedStreamAsked`), which is no line and has no id; a hint
 * (`FeedStreamHint`); a failed read (`FeedStreamUnreadable`); `{}` for
 * `readable`; the feed's end as the cursor to read on from, once a cursor expired (`FeedStreamExpired`); and nothing for `opened`
 * and for `bookmark`, whose id is where the stream has read to.
 */
export const FeedStreamEvent = Schema.Union([
  Schema.Struct({
    event: Schema.Literals(FEED_LINE_EVENTS).annotate({ description: 'What the line is about, as the event is named.' }),
    id: feedCursorId,
    data: Schema.fromJsonString(FeedStreamLine).pipe(Schema.annotateEncoded({ description: 'The JSON of the line.' })),
  }),
  Schema.Struct({
    event: Schema.Literal('bookmark').annotate({ description: "The event's name." }),
    id: feedCursorId,
    data: Schema.Literal('').annotate({ description: 'Empty: where the stream has read to is its id.' }),
  }),
  Schema.Struct({
    event: Schema.Literal('opened').annotate({ description: "The event's name: the stream's first, which a reader skips." }),
    data: Schema.Literal('').annotate({ description: 'Empty.' }),
  }),
  feedSaid('asked', FeedStreamAsked, 'The JSON of the run asked.'),
  feedSaid('hint', FeedStreamHint, 'The JSON of the hint.'),
  feedSaid('unreadable', FeedStreamUnreadable, 'The JSON of why the read failed.'),
  feedSaid('readable', Schema.Struct({}), 'The JSON `{}`.'),
  Schema.Struct({
    event: Schema.Literal('expired').annotate({
      description: "The event's name: the cursor given was older than the lines the feed keeps, or of a feed that is gone.",
    }),
    id: feedCursorId,
    data: Schema.fromJsonString(FeedStreamExpired).pipe(Schema.annotateEncoded({ description: 'The JSON of why the cursor expired.' })),
  }),
]);
export type FeedStreamEvent = typeof FeedStreamEvent.Type;

/**
 * `GET /api/feed/stream`'s query: `from=end`, the feed's end; `after`, a cursor this stream gave (a Last-Event-ID wins over it);
 * `until=end`, the feed read once. Each kept as text, refused in the api's words before the stream. The label query, given again for
 * another, the api reads off the request as it reads `GET /api/stats`' (`StatsQuery`).
 */
export const FeedQuery = {
  from: Schema.optionalKey(Schema.String.annotate({ description: "end, to start from the feed's end." })),
  after: Schema.optionalKey(
    Schema.String.annotate({ description: 'A cursor this stream gave, to read the lines after; a Last-Event-ID wins over it.' }),
  ),
  until: Schema.optionalKey(Schema.String.annotate({ description: 'end, to read the feed once and stop.' })),
};

/**
 * Why a wait ended: `matched`, a line a label query takes was read; `bound`, its bound came with none; `expired`, its cursor was
 * older than the lines the feed keeps, or of a feed that is gone.
 */
export const FEED_WAIT_ENDS = ['matched', 'bound', 'expired'] as const;

/** One of `FEED_WAIT_ENDS`. */
export type FeedWaitEnd = (typeof FEED_WAIT_ENDS)[number];

/**
 * What `GET /api/feed/wait` (`nemia wait`) answers: why it ended, the lines its label queries took (none at its bound), each an
 * `Event`, and the cursor after the last line it read, from which the next wait starts and loses no line.
 */
export const FeedWait = Schema.Struct({
  ended: Schema.Literals(FEED_WAIT_ENDS).annotate({
    description:
      'Why the wait ended: matched, a line its label queries take was read; bound, its bound came with none, or it was only checked (?dryRun=All); expired, its cursor was older than the lines the feed keeps, or of a feed that is gone: wait again from the cursor answered.',
  }),
  lines: Schema.Array(Event).annotate({
    description: 'The lines its label queries took, each an Event; empty at its bound or when the cursor expired.',
  }),
  cursor: Schema.String.annotate({
    description:
      "The cursor after the last line it read, from which the next wait starts (?from=) and loses no line; opaque, passed back as it is. The feed's end where the cursor expired.",
  }),
}).annotate({ identifier: 'FeedWait' });
export type FeedWait = typeof FeedWait.Type;

/**
 * `GET /api/feed/wait`'s query: `labelSelector`, a label query given once or again (`-l`), each kept as `nemia watch -l` takes it;
 * `from`, the cursor to read from (the feed's end when none); `for`, the bound as `nemia wait --for` takes it (`30s`, `4m`); `dryRun`, the
 * wait checked and not waited.
 */
const FeedWaitQuery = {
  labelSelector: Schema.optionalKey(
    Schema.Union([Schema.String, Schema.Array(Schema.String)]).annotate({
      description: 'A label query, given once or again, each as `nemia watch -l` takes it.',
    }),
  ),
  from: Schema.optionalKey(Schema.String.annotate({ description: "The cursor to read from; the feed's end when none." })),
  for: Schema.optionalKey(Schema.String.annotate({ description: 'The bound, as `nemia wait --for` takes it (30s, 4m).' })),
  dryRun: Schema.optionalKey(
    Schema.Literal(DRY_RUN_ALL).annotate({
      description:
        'All checks the wait without waiting: every refusal of a wait is answered, else at once bound, no lines, and the cursor the wait would start from.',
    }),
  ),
};

/**
 * What a read of the package's refuses with: a value it does not take, or a file that does not read, a 422; and a failure that is no
 * refusal, a 500 in its own words (`InternalError`).
 */
const readErrors = [Invalid, InternalError];

/** The parts of the daemon read (`GET /api/daemon?include=`): the daemon itself, the quota, the run slots and the passes. */
export const DAEMON_PARTS = ['daemon', 'quota', 'ceilings', 'passes'] as const;

/** What `GET /api/daemon` answers: each part asked, and none other. */
export const DaemonRead = Schema.Struct({
  daemon: Schema.optionalKey(
    Daemon.annotate({ description: "Where the store's daemon stands: its state, its holder, its pid and the url it serves at." }),
  ),
  quota: Schema.optionalKey(
    Quota.annotate({ description: "The subscription's quota, asked of the harness only where this part is named." }),
  ),
  ceilings: Schema.optionalKey(Ceilings.annotate({ description: 'The cap on runs in flight, and the runs it counts and holds.' })),
  passes: Schema.optionalKey(PassesRead.annotate({ description: 'The recent passes of the tick, their histogram, parts and summary.' })),
}).annotate({ identifier: 'DaemonRead' });
export type DaemonRead = typeof DaemonRead.Type;

/** A page of the daemon's log. */
export const DaemonLog = Schema.Struct({
  source: Schema.Literals(DAEMON_LOG_SOURCES).annotate({
    description: "Where the log is kept: journal, systemd's, or file, one the daemon's output is written to.",
  }),
  name: Schema.String.annotate({ description: "The unit the journal keeps the log under, or the file's path." }),
  lines: Schema.Array(Schema.String.annotate({ description: 'A line as it was printed, with no line end.' })).annotate({
    description:
      'The lines of the page, in the order they were printed. The last one of a file may be a line still being written; a line too long for one read of a file is answered in parts, a page each.',
  }),
  before: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The position to read the lines before this page from, as before; absent where no earlier line is kept.',
    }),
  ),
  next: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The position to read on from, as from, for what is printed after this page; a read there answers no line where there is none yet.',
    }),
  ),
}).annotate({
  identifier: 'DaemonLog',
  description: 'A page of what the daemon printed, about every factory of the machine.',
});
export type DaemonLog = typeof DaemonLog.Type;

/** The parts of the pause read (`GET /api/pause?include=`): the pause, its timeout and what a pause at once would cut. */
export const PAUSED_PARTS = ['paused', 'timeout', 'now'] as const;

/** What `GET /api/pause` answers: each part asked, and none other. */
export const PausedRead = Schema.Struct({
  paused: Schema.optionalKey(
    Paused.annotate({ description: 'Whether the store is paused, and what finishes, parks or is held under it.' }),
  ),
  timeout: Schema.optionalKey(PauseTimeoutAnswer),
  now: Schema.optionalKey(PauseNowRead.annotate({ description: 'What a pause at once would stop now.' })),
}).annotate({ identifier: 'PausedRead' });
export type PausedRead = typeof PausedRead.Type;

/**
 * The parts of the server read (`GET /api/server?include=`): the version, the upgrades, the store, the milestones, the storage and the scan
 * of what is beside it.
 */
export const SERVER_PARTS = ['version', 'upgrades', 'store', 'milestones', 'storage', 'scan'] as const;

/** What `GET /api/server` answers: each part asked, and none other. */
export const ServerRead = Schema.Struct({
  version: Schema.optionalKey(
    VersionAnswer.annotate({
      description: 'The version of the release the api runs, and the code it runs, with the newer release its check read.',
    }),
  ),
  upgrades: Schema.optionalKey(UpgradesRead.annotate({ description: 'The release going back would go to, and the last upgrade filed.' })),
  store: Schema.optionalKey(
    YourStore.annotate({ description: "The store's folders under the app's root, and the lines that file a factory." }),
  ),
  milestones: Schema.optionalKey(Milestones.annotate({ description: 'The milestones a store passes, in their order, one of them next.' })),
  storage: Schema.optionalKey(StoreStorage),
  scan: Schema.optionalKey(StorageScan),
}).annotate({ identifier: 'ServerRead' });
export type ServerRead = typeof ServerRead.Type;

/** The query of a fuller read: `include`, the parts it answers, comma-separated, as JSON:API's `include` names them. */
const IncludeQuery = {
  include: Schema.optionalKey(
    Schema.String.annotate({ description: "The parts the read answers, comma-separated; the read's own where none is named." }),
  ),
};

/** The server, the machine, the store's pause and the feed followed. */
export class ServerGroup extends HttpApiGroup.make('server').add(
  HttpApiEndpoint.get('health', '/api/health', { success: Health }).annotate(
    OpenApi.Description,
    'Says the api answers, and the version it runs where it knows it. Answers Health.',
  ),
  HttpApiEndpoint.get('series', '/api/series', {
    query: {
      range: Schema.optionalKey(Schema.String.annotate({ description: 'The range the series are read over: 24h, 7d, 30d or all.' })),
    },
    success: SeriesRead,
    error: readErrors,
  }).annotate(
    OpenApi.Description,
    "Reads the floor's series over a range (24h, 7d, 30d or all), each series and label set's points in time. Answers SeriesRead.",
  ),
  HttpApiEndpoint.get('metrics', '/api/metrics', { success: Metrics, error: readErrors }).annotate(
    OpenApi.Description,
    "Reads every metric of the api's runtime, by name and then attributes. Answers the list of metrics.",
  ),
  HttpApiEndpoint.get('server', '/api/server', { query: IncludeQuery, success: ServerRead, error: [BadRequest, ...readErrors] }).annotate(
    OpenApi.Description,
    "Reads the server: the release the api runs and the newest known, the releases kept and the upgrade under way, your store's folders and the line that turns Nemia on, where the store stands on the way to its first run that succeeded, what the store takes on the disk, part by part, with what becomes of each, and where the last scan of what is beside the store stands, with what the last whole one found. `include` names the parts, from version, upgrades, store, milestones, storage and scan; all six where none. Answers ServerRead.",
  ),
  HttpApiEndpoint.post('startScan', '/api/server/scan', { success: StorageScan, error: [InternalError] }).annotate(
    OpenApi.Description,
    'Starts a scan, in the background, of what Nemia’s work fills outside the store: each factory’s volumes there, the runtime’s own store where it is apart, and the command line’s cache. It reads names and sizes, opens no file and writes nothing there; it never walks your home folder whole, nor a harness’s own folder unless a factory mounts it. One runs at a time: where one does, starts none. Answers StorageScan, the scan as it then stands; GET /api/server?include=scan follows it.',
  ),
  HttpApiEndpoint.delete('stopScan', '/api/server/scan', { success: StorageScan, error: [NotFound, InternalError] }).annotate(
    OpenApi.Description,
    'Stops the scan that runs, and leaves what the last whole one found as it is. Answers StorageScan, the scan stopped. NotFound where none runs.',
  ),
  HttpApiEndpoint.get('daemon', '/api/daemon', {
    query: {
      ...IncludeQuery,
      last: Schema.optionalKey(Schema.String.annotate({ description: 'How many of the recent passes to read, for the passes part.' })),
    },
    success: DaemonRead,
    error: [BadRequest, ...readErrors],
  }).annotate(
    OpenApi.Description,
    "Reads the store's daemon, as its file says itself (where it stands, who started it, where it serves and when it last moved) and, by `include`, the subscription's quota, the run slots and the recent passes. daemon alone where none is named; the quota is asked only where named. Answers DaemonRead.",
  ),
  HttpApiEndpoint.get('daemonLog', '/api/daemon/log', {
    query: {
      from: Schema.optionalKey(Schema.String.annotate({ description: "The position to read on from, a page's next. Not with before." })),
      before: Schema.optionalKey(
        Schema.String.annotate({ description: "The position to read the lines before, a page's before. Not with from." }),
      ),
      limit: Schema.optionalKey(
        Schema.String.annotate({
          description: `The most lines to answer, a whole number from 1: ${DAEMON_LOG_PAGE.byDefault} where absent, and never more than ${DAEMON_LOG_PAGE.most}.`,
        }),
      ),
    },
    success: DaemonLog,
    error: [NotFound, Conflict, ...readErrors],
  }).annotate(
    OpenApi.Description,
    "Reads what the daemon printed, wherever its log is kept, a page at a time: its last lines where no position is named, else those before or after a position a page gave. The log is of every factory of the machine, so only the built-in admin role reads it, or a ClusterRole that names daemon/log. A read takes at most 256 KiB, so a page of long lines holds fewer than it asked. Answers DaemonLog. NotFound where the daemon's output goes to no log that can be found, as to a terminal or a pipe, Conflict where this api is not the store's daemon, and Invalid for a position given before the log moved.",
  ),
  HttpApiEndpoint.get('models', '/api/models', { success: HarnessModels, error: readErrors }).annotate(
    OpenApi.Description,
    'Reads the models each harness lists for a session, by canonical id, as the daemon last recorded them: an agent, a step, a card and a retry name a model by one of these ids. Answers HarnessModels.',
  ),
  HttpApiEndpoint.get('stats', '/api/stats', { query: StatsQuery, success: Stats, error: readErrors }).annotate(
    OpenApi.Description,
    "Reads the flow numbers of every run in the store over the range and filters asked, as one view: all (the default, each group's numbers with tallies, the runs that did not read and the system's health), headline, factories (every factory side by side, with the machine they share), or a tab of the Stats page (overview, steps, agents, skills, checks), each comparing the range with the same number of days just before it; the overview also carries its Insights, which fixed rules find over the range and the window before; and idle, how long each factory and all of them together had no session and no check at work, by day and by reason, with what each is doing now. Answers Stats.",
  ),
  HttpApiEndpoint.get('paused', '/api/pause', {
    query: IncludeQuery,
    success: PausedRead,
    error: [BadRequest, NotFound, ...readErrors],
  }).annotate(
    OpenApi.Description,
    "Reads the store's pause, or null where none stands, with each task still finishing under it and each session and check it holds; by `include`, also the pause timeout in force and what a pause at once would cut and cost. paused alone where none is named. Answers PausedRead.",
  ),
  HttpApiEndpoint.put('setPauseTimeout', '/api/pause/timeout', {
    payload: PauseTimeoutWrite,
    success: PauseTimeoutAnswer,
    error: [BadRequest, Invalid, InternalError],
  }).annotate(
    OpenApi.Description,
    "Sets the store's pause timeout from the body. Answers PauseTimeoutAnswer, the timeout in force and that this call wrote it.",
  ),
  HttpApiEndpoint.post('pause', '/api/pause', {
    payload: PauseWrite,
    success: PauseAnswer,
    error: [BadRequest, Conflict, Invalid, InternalError],
  }).annotate(
    OpenApi.Description,
    'Pauses the store: no pass starts new work, and each session parks at the end of its tool call, a call still in flight past the timeout cut; with now, the work in flight is cut at once. Answers the pause put, with what it cut and left, or that an earlier pause was kept.',
  ),
  HttpApiEndpoint.delete('resume', '/api/pause', { success: Resumed, error: [NotFound, InternalError] }).annotate(
    OpenApi.Description,
    "Lifts the store's pause: each parked session goes on as the same try, and the next pass files what waits. Answers Resumed, the pause lifted.",
  ),
  HttpApiEndpoint.post('pruneStrays', '/api/strays/prune', {
    payload: StraysPrune,
    success: StraysPruned,
    error: [BadRequest, Forbidden, InternalError],
  }).annotate(
    OpenApi.Description,
    "Lists the files and folders in the store that no run, card or proposal names, each with when Nemia removes it by itself or none where it waits on a person, as after a database is put back from an older copy. With paths, removes those of them that wait on a person; one that holds a git repository is left. The removal is refused to an agent's session (Forbidden, reason PersonOnly). Answers StraysPruned.",
  ),
  HttpApiEndpoint.get('wall', '/api/wall', { success: Wall, error: readErrors }).annotate(
    OpenApi.Description,
    "Reads whether this machine runs each session inside the operating system's wall, what it lacks with the commands that mend it, and whether a person allowed sessions to run without one. While the machine cannot and nobody allowed it, no session starts. Answers Wall.",
  ),
  HttpApiEndpoint.put('allowBare', '/api/wall/bare', {
    payload: BareWrite,
    success: Wall,
    error: [BadRequest, Forbidden, Invalid, InternalError],
  }).annotate(
    OpenApi.Description,
    "Records a person's word that sessions may run with no wall where this machine cannot make one; a word that stands is kept as it is. A machine that can wall still walls every session. Refused to an agent's session (Forbidden, reason PersonOnly), whatever its roles grant. Answers Wall, as it reads then.",
  ),
  HttpApiEndpoint.delete('disallowBare', '/api/wall/bare', { success: Wall, error: [Forbidden, NotFound, InternalError] }).annotate(
    OpenApi.Description,
    "Takes back a person's word that sessions may run with no wall: where the machine cannot make one, no session starts from then on, and one at work ends as it would have. Refused to an agent's session (Forbidden, reason PersonOnly), and NotFound where no word stands. Answers Wall, as it reads then.",
  ),
  HttpApiEndpoint.get('wait', '/api/feed/wait', { query: FeedWaitQuery, success: FeedWait, error: [BadRequest, Invalid] }).annotate(
    OpenApi.Description,
    "Waits on the feed for lines the label queries take, from a cursor, up to a bound. Answers FeedWait: why it ended, the lines as Events, and the cursor the next wait starts from; with ?dryRun=All it checks the wait and answers at once. It is the fallback for a client that can only call tools, and it polls: the MCP port's instructions name the two ways that need no polling, a channel and a subscriptions/listen stream of the feed's resources.",
  ),
  HttpApiEndpoint.get('feed', '/api/feed/stream', {
    query: FeedQuery,
    headers: {
      'last-event-id': Schema.optionalKey(
        Schema.String.annotate({ description: 'The id of the last event received, which an EventSource sends on reconnecting.' }),
      ),
    },
    success: HttpApiSchema.StreamSse({ events: FeedStreamEvent }),
    error: [BadRequest, Invalid],
  }).annotate(
    OpenApi.Description,
    'Follows the feed as server-sent events from a cursor or the last event id: each line as it is written, bookmarks and hints. Answers a stream of FeedStreamEvent.',
  ),
) {}
