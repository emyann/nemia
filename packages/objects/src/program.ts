/**
 * The Program: a long-lived command a template declares (`programs/<name>/program.yaml`), which the daemon keeps running for each factory
 * made from it. Its `spec` is what the document says: the line it runs, the conditions it writes, the events it listens to and the
 * duties it takes in a run's setup or teardown. A template's programs are served as `Program` objects, in no namespace, beside its
 * workflows, agents and skills. Plain Schemas of JSON.
 */
import { Schema } from 'effect';
import { API_VERSION, ObjectMeta, listOf } from './meta.ts';
import { EnvValue } from './secret.ts';
import { ConditionReason } from './condition-form.ts';
import { DUTY_PHASES, PROGRAM_PHASES } from './words.ts';
import { LIFECYCLE_EVENT_NAMES } from './words-lifecycle.ts';

/** What a program takes on for every run of its factory. */
export const ProgramDuty = Schema.Struct({
  condition: Schema.String.annotate({
    description: 'The condition the program writes on the run to answer it, one of its writes:, and the name the duty has.',
  }),
  phase: Schema.Literals(DUTY_PHASES).annotate({
    description: 'When it is asked: setup, before the run files its first step; teardown, once the ended run gives back its worktree.',
  }),
  optional: Schema.Boolean.annotate({
    description: 'Whether a run starts without waiting for it; always false in teardown.',
  }),
});
export type ProgramDuty = typeof ProgramDuty.Type;

/** A public event a program listens to, and what it is narrowed to. */
export const ProgramListen = Schema.Struct({
  event: Schema.Literals(LIFECYCLE_EVENT_NAMES).annotate({
    description: 'The public event it listens to, by the reason the event is served under.',
  }),
  workflow: Schema.optionalKey(
    Schema.String.annotate({ description: 'The workflow whose runs it listens to; absent where it listens to every one.' }),
  ),
  step: Schema.optionalKey(
    Schema.String.annotate({
      description: 'The step it listens to, on an event that names one; absent where it listens to every one.',
    }),
  ),
  labels: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.String).annotate({
      description: 'The labels a run carries for its events to be listened to, each key with its value; absent where any run is.',
    }),
  ),
});
export type ProgramListen = typeof ProgramListen.Type;

/**
 * What a program listens to in words, each event with what it is narrowed to in brackets: `StepSignedOff (build/review, team=web)`.
 * @param listens The program's entries, or undefined where it listens to nothing.
 */
export const listensWords = (listens: readonly ProgramListen[] | undefined) =>
  (listens ?? []).map(({ event, workflow, step, labels }) => {
    const where = step === undefined ? workflow : `${workflow ?? '*'}/${step}`;
    const narrowed = [...(where === undefined ? [] : [where]), ...Object.entries(labels ?? {}).map(([key, value]) => `${key}=${value}`)];
    return narrowed.length === 0 ? event : `${event} (${narrowed.join(', ')})`;
  });

/** What a program's document says. */
const ProgramSpec = Schema.Struct({
  run: Schema.String.annotate({
    description:
      "The command line the daemon runs with the shell, for as long as the factory lives: in the factory's tree, or, for a shared program, in the copy of its carried files.",
  }),
  shared: Schema.optionalKey(
    Schema.Boolean.annotate({
      description:
        'Whether one process of the program serves every factory whose declaration of it and carried files are the same; absent where each factory runs its own.',
    }),
  ),
  env: Schema.optionalKey(
    Schema.Record(Schema.String, EnvValue).annotate({
      description:
        'The variables its process is given, by name: each a text, or a key of a Secret of the factory, served as the reference it is. While a key it names has no value, the program waits. A shared program names no Secret. Absent where it is given none of its own.',
    }),
  ),
  writes: Schema.Array(Schema.String).annotate({
    description:
      'The conditions the program writes, by name, each one a check of a step may wait on (`condition:`); empty where it writes none.',
  }),
  listens: Schema.optionalKey(
    Schema.Array(ProgramListen).annotate({
      description:
        "The public events the program says it listens to, each narrowed by workflow, step or a run's labels where it says so. It grants nothing and holds no run: what the program may read is its role's. Absent where it listens to none.",
    }),
  ),
  states: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Array(ConditionReason)).annotate({
      description:
        'The states the program gives each condition, by the condition it writes: every write of that condition by the program gives one of them as its reason, a duty it answers included. A condition not named here is written with any reason, or none; absent where the program declares none.',
    }),
  ),
  duties: Schema.Array(ProgramDuty).annotate({
    description: "What the program takes on in a run's setup or teardown; empty where it takes nothing.",
  }),
}).annotate({
  description:
    'The program as its document says it: the line it runs, whether factories share it, the variables it is given, the conditions it writes, the events it listens to and the duties it takes.',
});

/** Where a factory's program runs now: its phase, how many times the runtime started it again, and since when the phase has held. */
const ProgramStatus = Schema.Struct({
  phase: Schema.Literals(PROGRAM_PHASES).annotate({
    description:
      'Pending where its task is not filed yet, Waiting where it is to start and has not: a key it names has no value, it was asked to start again, or the runtime has not admitted it yet (the message says which), Running where its process is up or waits out its back-off, Down where the runtime settled it.',
  }),
  restarts: Schema.Finite.annotate({ description: 'How many times the runtime started the program again after its process ended.' }),
  since: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'When the program entered its phase, as an ISO timestamp; the filing time while it waits to be admitted; absent while it is Pending, waits for a value or is to start again.',
    }),
  ),
  message: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'Why the program waits where it is Waiting, and what a person types where it is Down, so it runs again; absent where it runs.',
    }),
  ),
}).annotate({ description: 'Where a factory’s program runs now.' });

/** A program of a template, as an object; a factory's carries its `status`, a template's declaration none. */
export const Program = Schema.Struct({
  apiVersion: Schema.Literal(API_VERSION).annotate({ description: 'The version the object is served under, nemia/v1.' }),
  kind: Schema.Literal('Program').annotate({
    description: 'What the object is: a Program, a long-lived command a template keeps running.',
  }),
  metadata: ObjectMeta,
  spec: ProgramSpec,
  status: Schema.optionalKey(
    ProgramStatus.annotate({
      description: "Where the factory's program runs now; absent on a template's declaration, which no factory runs yet.",
    }),
  ),
}).annotate({ identifier: 'Program' });
export type Program = typeof Program.Type;

/** A page of what a factory's program printed, out of one of the runtime's starts of it. */
export const ProgramLog = Schema.Struct({
  attempt: Schema.NullOr(Schema.Finite).annotate({
    description:
      'Which start of the program printed the lines, counted from 1; null where it has not started yet. An earlier one is read by its number, as attempt.',
  }),
  running: Schema.Boolean.annotate({ description: 'Whether the process that printed the lines still runs, so more may come.' }),
  lines: Schema.Array(Schema.String.annotate({ description: 'A line as it was printed, on either stream, with no line end.' })).annotate({
    description:
      'The lines of the page, in the order they were printed. The last one may be a line still being written; a line too long for one read is answered in parts, a page each.',
  }),
  before: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The position to read the lines before this page from, as before; absent where the page starts at the first line, and where those before it are gone.',
    }),
  ),
  next: Schema.optionalKey(
    Schema.String.annotate({
      description:
        'The position to read on from, as from, for what is printed after this page; a read there answers no line where there is none yet. Absent where the program has not started yet, and where the start is too old to be kept.',
    }),
  ),
  gone: Schema.optionalKey(
    Schema.Literal(true).annotate({
      description:
        'What the program printed before these lines is no longer kept: its latest output is, a few MiB of it, and that of its last five starts. With no line and no next, nothing of the start is. Absent where nothing before the page is lost.',
    }),
  ),
}).annotate({
  identifier: 'ProgramLog',
  description: "A page of what a factory's program printed since the runtime started it.",
});
export type ProgramLog = typeof ProgramLog.Type;

/** A page of a template's programs. */
export const ProgramList = listOf('Program', Program).annotate({ identifier: 'ProgramList' });
export type ProgramList = typeof ProgramList.Type;
