/**
 * The engine's `say` verb, and what refuses it: words handed to the running session of a task's attempt in flight through its harness,
 * then journalled as a `said` entry with where the session's transcript stood as they went (`transcriptEndOf`); or, to a task that has
 * started no attempt, journalled as kept for its first (`ahead`), whose brief holds them (`briefWithSaid`). The journal's order says
 * which: the store refuses a kept word once its attempt has started, and the word goes to the session instead, so none is lost or given
 * twice.
 */
import { REFUSAL_REASONS, type RefusalReason } from '../core/refusal-reasons.ts';
import type { Harnessed } from './harnessed.ts';
import { Effect, Schema } from 'effect';
import { fold, idleOf, isLive, waitsOnPerson, type Event, type Said, type State } from '../core/index.ts';
import { Journal, type JournalError } from '../core/engine/index.ts';
import type { Runner } from '../harness/index.ts';
import { isRemote, isSpec } from './options.ts';
import { sessionReached, unsentOf, wordsOf, type LookAgain, type WrittenVerb } from './written-verb.ts';
import { transcriptEndOf } from './transcript-end.ts';
import { TaskId } from '../core/model.ts';

/** Words `say` will not hand to a session, and why, in words that say what to do instead. Nothing was sent or journalled. */
export class SayRefused extends Schema.TaggedError<SayRefused>()('SayRefused', {
  reason: Schema.Literals(REFUSAL_REASONS),
  message: Schema.String,
}) {}

/**
 * Words `say` could not hand over, or could not journal, for a reason that may pass: a registry that could not be read, a harness that
 * did not take them, a store that did not write. `cause` is what failed, when something did. Ask again.
 */
export class SayUnsent extends Schema.TaggedError<SayUnsent>()('SayUnsent', {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect()),
}) {}

/** What to do instead of saying words to a session that is not there to hear them. */
const RESUME = 'Continue its session with a new task that carries the words (`resumeFrom`).';

/** `say`'s refusal, in its words. */
const refused = (reason: RefusalReason, message: string) => new SayRefused({ reason, message });

/** `say` as a verb written to a session: its reach is the runner's `say`, and a spec without one says why in its `noChannel`. */
const SAY: WrittenVerb<SayRefused, SayUnsent, NonNullable<Harnessed['runner']['say']>> = {
  refused,
  unsent: (message, cause) => new SayUnsent({ message, cause }),
  reachOf: ({ runner }) => runner.say,
  unreached: ({ name, config: h }) =>
    (isSpec(h) ? h.noChannel : undefined) ?? `the \`${name}\` harness has no channel into a running session. ${RESUME}`,
  looked: 'registry',
  undone: 'said',
  open: {
    settled: ' to hear anything',
    instead: RESUME,
  },
};

/**
 * How long after its attempt's start `say` looks for a session its harness does not list yet: past it, `say` answers without a wait. For a
 * caller that must not wait, and asks later.
 */
export const SAY_LOOKS_MS = 15_000;

/** How `say` looks for that session: within `SAY_LOOKS_MS`, and how often. */
const STARTING: LookAgain = { withinMs: SAY_LOOKS_MS, everyMs: 100 };

/**
 * Whether words said to the task now are kept for its first attempt: it has started none, is neither settled nor asked to stop, and its
 * brief is read — a task that names its process (`config.command`) has none read, and its harness refuses the words in its own.
 */
const keptAhead = (state: State) =>
  state.filedAt !== undefined &&
  !state.settled &&
  !state.stopRequested &&
  state.attempts.length === 0 &&
  state.config?.command === undefined;

/**
 * Who said the words, as `Engine.say` is told it, journalled with them: `by`, in the caller's words, and `actor`, the caller's own fields
 * for the same, kept as given.
 */
export type SayOptions = { readonly by?: string; readonly actor?: Readonly<Record<string, string>> };

/**
 * `say` over the engine's journal (`read`, `go`), its runners and harnesses, and the harness a task runs on (`harnessOf`), as
 * `Engine.say` describes it.
 * @param go Runs an effect with the engine's journal and runners provided.
 * @param read Reads a task's journal, by its id.
 * @param harnessOf The harness that answers for a task in a given state.
 * @param starting How a session of an attempt just started is looked for again: `STARTING` where absent.
 */
export const sayVerbOf = (
  go: <A, E>(e: Effect.Effect<A, E, Journal | Runner>) => Effect.Effect<A, E>,
  read: (taskId: string) => Effect.Effect<readonly Event[], JournalError>,
  harnessOf: (state: State) => Harnessed,
  starting = STARTING,
) => {
  const journalled = (taskId: string, said: Said) =>
    go(Effect.flatMap(Journal, (j) => j.append(TaskId.read(taskId), { kind: 'said', ...said })));
  const keptFor = (taskId: string, text: string, who: SayOptions) => {
    const kept: Said = { at: new Date().toISOString(), attempt: 1, text, after: null, ahead: true, ...who };
    return journalled(taskId, kept).pipe(
      Effect.as<Said | undefined>(kept),
      Effect.catchIf(
        (e) => e.reason === 'AttemptOutOfOrder',
        () => Effect.succeed(undefined),
      ),
      unsentOf(SAY, (e) => `the words could not be kept for ${taskId} (${wordsOf(e)}). Nothing was journalled; ask again.`),
    );
  };
  return Effect.fn('Engine.say')(function* (taskId: string, text: string, { by, actor }: SayOptions = {}) {
    if (typeof text !== 'string' || !text.trim())
      return yield* Effect.fail(refused('BadArgument', '`text` is empty. Give the words the session should hear.'));
    const who = { ...(by === undefined ? {} : { by }), ...(actor === undefined ? {} : { actor }) };
    const filed = fold(taskId, yield* read(taskId));
    const kept = keptAhead(filed) ? yield* keptFor(taskId, text, who) : undefined;
    if (kept !== undefined) return kept;
    const {
      state,
      harnessed,
      reach: deliver,
      last,
      name,
      sighting,
    } = yield* sessionReached({ go, read, harnessOf }, SAY, taskId, starting);
    const { name: harness, runner, config: h } = harnessed;
    if (!isLive(sighting.state) && !idleOf(state, sighting)) {
      return yield* Effect.fail(
        refused(
          'WrongState',
          `\`${taskId}\`'s session is \`${sighting.state}\` on its harness, not running: the next pass writes its end. ${RESUME}`,
        ),
      );
    }
    if (isRemote(h) && !waitsOnPerson(sighting.state)) {
      return yield* Effect.fail(
        refused(
          'WrongState',
          `\`${taskId}\` runs on the \`${harness}\` remote A2A agent, whose Task takes words only once it asks for input, and it is at work. Say them when \`ae ls\` shows it waiting, or ${RESUME.charAt(0).toLowerCase()}${RESUME.slice(1)}`,
        ),
      );
    }
    const after = yield* transcriptEndOf(runner, name);
    yield* go(deliver({ name, sessionId: sighting.sessionId }, text)).pipe(
      unsentOf(SAY, (e) => `${name} was not given the words (${wordsOf(e)}). Nothing was journalled.`),
    );
    const said: Said = { at: new Date().toISOString(), attempt: last.n, text, after, ...who };
    yield* journalled(taskId, said).pipe(
      unsentOf(SAY, (e) => `${name} was given the words, but they could not be journalled (${wordsOf(e)}): the record does not show them.`),
    );
    return said;
  });
};
