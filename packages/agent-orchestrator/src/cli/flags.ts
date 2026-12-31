/**
 * What the CLI's verbs and runners share: the help, a verb's shape, how a program is given its place, a usage refusal.
 */
import { Effect } from 'effect';
import {
  CLI_VERBS,
  Invalid,
  PlaceService,
  TABLE,
  helpOf,
  storeConfigLayer,
  type Env,
  type engine,
  type StoreConfig,
  type StoreRoot,
  type Place,
  runWith,
  type Command,
} from '../runner.ts';

/** The engine the verbs talk to: the board under `WF_ROOT`, unless a test hands one of its own. */
export type Engine = ReturnType<typeof engine>;

/**
 * `program` given `place`, and the store's root and settings from `env`, the environment `main` composes from (`storeConfigLayer`:
 * `StoreRoot`, `StoreConfig`), and still to be run: how a command gives its program the place `main` was handed, the root a read of the
 * store asks (a run's unfrozen steps among them) and the settings a verb reads (`WF_MAX_RUNS`).
 * @param env The environment the store's root and settings are read from.
 * @param place The place the program is given.
 * @param program The program to give them.
 */
export const placedIn = <A, E, R>(env: Env, place: Place, program: Effect.Effect<A, E, R>) =>
  Effect.provide(Effect.provide(program, PlaceService.layer(place)), storeConfigLayer(env)) satisfies Effect.Effect<
    A,
    E,
    Exclude<Exclude<R, PlaceService>, StoreRoot | StoreConfig>
  >;

/**
 * What `command`'s handler answers for `input`, the one seam `commanded` calls an entry through: its handler run over the engine `e`,
 * given `place` and the store `env` names (`placedIn`). A refusal is thrown as it was.
 * @param env The environment the store's root and settings are read from.
 * @param e The engine the handler runs over.
 * @param place The place the handler is given.
 * @param command The command, by its handler.
 * @param input The handler's input, decoded.
 */
export function answered<D extends object, I>(env: Env, e: Engine, place: Place, command: Pick<Command<D, I>, 'handler'>, input: I) {
  return runWith(e, placedIn(env, place, command.handler(input)));
}

/**
 * The lines `command` prints of `data`, where it prints: a command the client holds prints there, and none here.
 * @param command The command, by its printer where it has one.
 * @param data What its handler answered.
 * @param input The input its handler was given.
 */
export const printed = <D extends object, I>(command: Partial<Pick<Command<D, I>, 'print'>>, data: D, input: I) =>
  command.print?.(data, input) ?? [];

/** What `wf`, the alias of `nemia`, prints on stderr before it runs the command it is given, one line naming what to type next. */
export const WF_HINT = 'wf is now nemia: type `nemia <args>`; wf stays an alias until a later release removes it.';

/** What `nemia` prints for no verb, for a verb it does not know, and for a verb given too little to act on. */
export const HELP = `nemia — run a workflow of agent steps

${helpOf(TABLE)}
${helpOf(CLI_VERBS)}

A workflow is a folder of markdown files. One file is one step:

    ---
    harness: codex        # claude (default) | codex
    after: implement      # what must finish first: verified, or unverified if it has no check
    output: review.json   # what its closeout declares for a later step: a JSON Schema beside it
    loop: implement       # again: true in its closeout runs implement again, then this step
    rounds: 3             # at most this many rounds (3 unless set), then a person decides
    ---
    Review the change in this workspace as a second engineer would.

No key is control flow: \`after\` orders, \`resume\` continues, \`check\` measures, \`retries\` counts the
tries the run may re-file a step its check refused, \`gate\` holds a step's handoff for a person's nemia approve,
\`denials\` holds one whose try the harness denied a call, \`output\` declares what a closeout says for a later step and \`input\` reads it, \`loop\` is the edge back
and \`rounds\` counts it — whether to go round is the step's own \`again\` — and the rest (model, effort,
permissionMode on Claude Code, sandbox on Codex, tools, disallowedTools, allowedTools, remote, deadlineSeconds, memory, budget) say who does the work,
with what, who may drive it, for how long, in how much memory and for how much. Everything else the agent is told is prose.

  nemia get runs says what the run established: verified ✓ · checking · failed ✗ check (exit N)
  · unverified (no check: declared) · unsigned (ended without its closeout, or without a field its
  output: declares, or naming a file the run does not have, or its work could not be committed) · BLOCKED · rounds exhausted (asked for another round on the last)
  · over budget $4.20 of $3 (its tries have cost their budget: or more, and nothing more is filed for
  it on the run's word) · budget exhausted (its harness ended its session at its budget:)
  · denied (its harness denied its try a call, and the step says denials: fail: nothing after it is filed)
  · awaiting approval (at its gate: nothing after it is filed until nemia approve).

  → to decide names a run at its result that nobody has decided: a step at its gate, with the nemia approve
  that answers it — or its branch ahead of the base branch with nothing having merged it.

  WF_ROOT            where runs and the engine's board live, an absolute path (default ~/.agent-workflows)
  WF_MAX_CONCURRENT  sessions at work per pool at once, a whole number from 1 (default 2): claude, codex
                     and checks each a pool; a blocked session holds no slot; one run's review competes
                     with another run's implement
  WF_KEPT_TURNS      turns a person waits on kept room for, a whole number from 0 (default 1): places
                     per pool beyond WF_MAX_CONCURRENT, which only an answer, a retry or an upgrade
                     a person asked for takes, and a session's ask of memory each, in which a check
                     may start too; 0 keeps none
  WF_MAX_RUNS       runs in flight at once (unset or 0: no cap): a run with nothing filed waits for a
                     slot, oldest first; a run waiting on --after counts once it is filed; a run of a
                     one-step workflow that says slot: none is not counted and never waits for one

nemia watch follows what the workflow decides: a step at its gate, one blocked, a run waiting on another,
done. To follow what the engine does under it — each attempt started, ended, settled — use the engine:
a run's task ids carry the run and the step, so its output already names the work. Point it at this board:

    AE_ROOT="\${WF_ROOT:-$HOME/.agent-workflows}/engine" ae watch`;

/**
 * A refusal of the command line, thrown as `Invalid` (exit 2): never returns.
 * @param message What was wrong, and the command to type instead.
 * @param field The flag it is about, where the caller knows it.
 */
export const usage = (message: string, field?: string): never => {
  throw new Invalid({ message, details: { causes: [{ reason: 'FieldValueInvalid', ...(field === undefined ? {} : { field }) }] } });
};
