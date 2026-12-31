/**
 * Telling a run's sessions at work that the rules of their factory changed (`tellRules`), through the engine's `say`, in the factory's
 * name: the pass over a run calls it, and it writes what each session then holds onto the record that pass writes. Level-triggered: it
 * compares what each session holds with what it should, on every pass, so nothing rests on having seen the edit. A verb, reaching the
 * runtime through the client (`runtime-client.ts`).
 */
import { Cause, Clock, Effect, Exit } from 'effect';
import { actorWords, type Actor } from 'objects';
import { isCommandNode } from '../command-node/index.ts';
import { StoreRoot } from '../config/root.store.ts';
import { FrozenDoor } from '../frozen/frozen.store.ts';
import { rulesFilesOf, rulesKept } from '../frozen/rules.store.ts';
import { setAside, type Run, type StepRecord, type TaskPhase } from '../record/record.ts';
import { isRefusal } from '../refusal/refusal.ts';
import { follows, type PassRevisions } from '../revisions/pin.verb.ts';
import { runNamespace } from '../run-list/index.ts';
import { asked, SAY_LOOKS_MS, type Engine, type TaskView } from '../runtime-client.ts';
import type { StepSpec } from '../step/step.ts';
import { saidByFactory } from '../say/say.ts';
import { saidIn } from '../views/views.verb.ts';
import { waitsForWord } from '../views/views-words.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { rulesOwed, rulesWords, tellAt } from './rules-told.ts';

/** The most sessions one pass tells, over every run it judges: each is a look at its harness and a write to its session. */
const TELLINGS_A_PASS = 4;

/** How long after a pass that told its most a run still owed is judged again. */
const TELL_AGAIN_MS = 1_000;

/** How long after a session could not be told it is asked again: until then it takes none of what a pass may tell. */
const TELL_FAILED_MS = 30_000;

/** How many more sessions the pass may tell, counted down as it asks. */
export type Tellings = { left: number };

/** What a pass that has told nobody may still tell: one for each pass, shared by the runs it judges. */
export const tellingsOf = () => ({ left: TELLINGS_A_PASS }) satisfies Tellings;

/** What the pass read of the run that a telling is judged by. */
type TellRead = {
  readonly steps: readonly StepSpec[];
  readonly views: ReadonlyMap<string, TaskView>;
  readonly phaseOf: (taskId: string) => TaskPhase;
};

/** The mark of the rules a session holds, as its step's record keeps it. */
type RulesMark = NonNullable<StepRecord['rulesHeld']>;

/** A step whose session is at work, or filed and not begun: its record, its task and the engine's view of it. */
type AtWork = { readonly step: StepSpec; readonly record: StepRecord; readonly taskId: string; readonly view: TaskView };

/**
 * The steps of `run` whose session could be told now or soon: with an agent on a harness of this machine, their task running or filed and
 * not begun, not waiting for a person's word and not asked to stop. No command node, whose agent is who it acts as: it runs no session.
 */
const stepsAtWork = (run: Run, reads: TellRead) => {
  const waits = waitsForWord(reads.views);
  return reads.steps.flatMap((step) => {
    const record = run.steps[step.name];
    const taskId = record?.taskId;
    if (!record || !taskId || !step.agent || isCommandNode(step) || isRemoteHarness(step.harness)) return [];
    const phase = reads.phaseOf(taskId);
    const view = reads.views.get(taskId);
    if ((phase !== 'running' && phase !== 'pending') || !view || waits(taskId) || view.state.stopRequested) return [];
    return [{ step, record, taskId, view } satisfies AtWork];
  });
};

/**
 * `words` said to the session of `taskId` by `actor`: `told`, `no way in` where its harness has no channel into a session, or why it was
 * not told this time. Fails with nothing: a session that ended meanwhile, or words not delivered, is for the next pass.
 */
const saidNow = Effect.fnUntraced(function* (e: Engine, taskId: string, words: string, actor: Actor) {
  const exit = yield* Effect.exit(asked('say', e.say(taskId, words, { by: actorWords(actor), actor })));
  if (Exit.isSuccess(exit)) return { kind: 'told' } as const;
  if (Cause.hasInterrupts(exit.cause)) return yield* Effect.failCause(exit.cause);
  const err = Cause.squash(exit.cause);
  if (isRefusal(err) && err.details?.causes?.some((cause) => cause.reason === 'Unsupported')) return { kind: 'no way in' } as const;
  return { kind: 'untold', why: err instanceof Error ? err.message : String(err) } as const;
});

/**
 * The rules a session holds, those its harness refused, null for none, and when it last could not be told, null where it was: off its
 * record's mark where that is its task's, else those of its frozen step.
 */
const heldBy = (home: string, record: StepRecord, taskId: string, frozen: string, file: string | null) => {
  const mark = record.rulesHeld?.taskId === taskId ? record.rulesHeld : undefined;
  if (mark === undefined) return { held: frozen, refused: null, untoldAt: null };
  const known = [frozen, ...(file === null ? [] : [file])];
  return {
    held: rulesKept(home, mark.files, known) ?? '',
    refused: mark.refused === undefined ? null : (rulesKept(home, mark.refused, known) ?? null),
    untoldAt: mark.untoldAt ?? null,
  };
};

/** What one pass did of one session it owes rules: the mark of what it holds now, what to say, and when to look again; each where any. */
type Outcome = { readonly mark?: Omit<RulesMark, 'taskId'>; readonly note?: string; readonly at?: number };

/** What a session at work holds, is owed, and is told by. */
type Owing = AtWork & { readonly factory: string; readonly held: string; readonly owed: string; readonly untoldAt: string | null };

/**
 * One session told the rules it is owed, where the pass may tell it now: neither before the engine would answer without a wait, nor soon
 * after it could not be told, so those that cannot be do not take the bound from those that can, nor past the pass's bound. The rules are
 * kept before they are said, so the mark that names them never points at nothing.
 */
const toldOne = Effect.fnUntraced(function* (e: Engine, { step, taskId, view, factory, held, owed, untoldAt }: Owing, tellings: Tellings) {
  const now = yield* Clock.currentTimeMillis;
  const ready = tellAt(view.state.attempts.at(-1), now, SAY_LOOKS_MS);
  if (ready === null) return {} satisfies Outcome;
  const at = untoldAt === null ? ready : Math.max(ready, Date.parse(untoldAt) + TELL_FAILED_MS);
  if (at > now) return { at };
  if (tellings.left <= 0) return { at: now + TELL_AGAIN_MS };
  const { frozen } = yield* FrozenDoor;
  const files = yield* frozen.keep(rulesFilesOf(owed));
  const words = rulesWords(factory, held, owed);
  if (saidIn(view).filter(saidByFactory).at(-1)?.text === words) return { mark: { files } };
  tellings.left -= 1;
  const said = yield* saidNow(e, taskId, words, { kind: 'factory', factory });
  if (said.kind === 'told') return { mark: { files } };
  if (said.kind === 'untold')
    return {
      mark: { files: yield* frozen.keep(rulesFilesOf(held)), untoldAt: new Date(now).toISOString() },
      note: `${step.name}: its session was not told its factory's new rules, and is told on a later pass: ${said.why}`,
      at: now + TELL_FAILED_MS,
    };
  return {
    mark: { files: yield* frozen.keep(rulesFilesOf(held)), refused: files },
    note: `${step.name}: its harness has no way to tell a session at work, which keeps the rules it started with until its next try`,
  };
});

/**
 * Tell each session of `run` at work the change of its factory's rules it is owed (`rulesOwed`), and mark on the run's record what it
 * holds now (`StepRecord.rulesHeld`): answers what to say of it, whether the record is to be written, and when the run is to be judged
 * again for a session this pass left untold, null where none was.
 *
 * It never waits for a session: one just started, which the engine would look for (`SAY_LOOKS_MS`), is told by the pass its wait is over
 * at, and past the pass's bound (`tellings`) the rest are told by the passes after. A session filed and not begun has its words kept for
 * its brief by the engine. A pass that died after the words and before the record finds them the last the factory said to the task, and
 * writes the record alone. A harness with no way into a session is asked once for the same rules; any other failure is marked and asked
 * again after `TELL_FAILED_MS`, and neither fails this pass.
 * @param e The engine the sessions run on.
 * @param run The run, whose step records are marked in place.
 * @param reads What the pass read of the run's steps and tasks.
 * @param revisions What the pass reads once of each factory.
 * @param tellings How many more sessions the pass may tell, counted down here.
 */
export const tellRules = Effect.fn('tellRules')(function* (
  e: Engine,
  run: Run,
  reads: TellRead,
  revisions: PassRevisions,
  tellings: Tellings,
) {
  const notes: string[] = [];
  const wakes: number[] = [];
  let wrote = false;
  const atWork = setAside(run) ? [] : stepsAtWork(run, reads);
  if (atWork.length === 0) return { notes, wrote, wakeAt: null };
  const home = yield* StoreRoot;
  const file = yield* revisions.rules(run);
  const following = yield* follows(run, revisions);
  for (const session of atWork) {
    const { step, record, taskId } = session;
    const frozen = step.agent?.factoryRules ?? '';
    const { held, refused, untoldAt } = heldBy(home, record, taskId, frozen, file);
    const owed = rulesOwed({ atWork: true, follows: following, file, frozen, held, refused });
    if (owed === null) continue;
    const { mark, note, at } = yield* toldOne(e, { ...session, factory: runNamespace(run.factory), held, owed, untoldAt }, tellings);
    if (note !== undefined) notes.push(note);
    if (at !== undefined) wakes.push(at);
    if (mark === undefined) continue;
    run.steps[step.name] = { ...record, rulesHeld: { taskId, ...mark } };
    wrote = true;
  }
  return { notes, wrote, wakeAt: wakes.length > 0 ? Math.min(...wakes) : null };
});
