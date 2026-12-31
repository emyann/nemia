/**
 * Words a person says to a step's session while it runs (`nemia say`): what the engine journalled (`Said`, `SaidTo`), what the package
 * refuses before the engine is asked (`sayRefusal`), when the words are kept for a step's first try instead (`saidAhead`, `keptBefore`),
 * and how `nemia get runs` and `nemia decide` show them (`saidWord`, `saidBeforeWord`, `saidLines`), those a factory said to tell its new
 * rules among them (`saidByFactory`, `rulesToldWord`). Pure.
 */
import type { SaidAfter } from 'objects';
import { holdOf } from '../wait-point/wait-point.ts';
import { fenced, pastPrune, prunedWords, tryOf, type Run } from '../record/record.ts';
import { heldOn, holdWord } from '../wait/wait.ts';
import type { KeptBefore } from '../../contracts/kept-before.contract.ts';
import type { SaidBy } from '../../contracts/step-speaker.contract.ts';
import type { SayRefusal } from '../../contracts/say-refusal.contract.ts';
import { AGENT_OPENS, AGENT_WRITES } from './agent-frame/agent-frame.ts';

/**
 * Words said to a step's session while it ran, a person's (`nemia say`) or its factory's (`tellRules`), as the engine journalled them:
 * when, to which attempt of the step's task, the words as given, and the last event of the session's transcript before they went (`after`,
 * `{ kind, id }`, null when the engine read none). `ahead` where the session had not begun, so the words wait for its brief, and `by`, who
 * said them, as a person reads it, `actor` the same as data. The engine's own `Said`, named here because this file does not import the
 * engine: views.verb.ts reads it off the task's `state.said`. The engine's journal is the record, and the run keeps no copy.
 */
export type Said = {
  at: string;
  attempt: number;
  text: string;
  after?: { kind: SaidAfterKind; id: string } | null;
  ahead?: true;
  by?: string;
  actor?: Readonly<Record<string, string>>;
};

/**
 * The kind of the transcript event a said message follows: the runtime's `TranscriptEvent['kind']`, written out here because this file
 * imports no runtime, and held equal to it in `runtime-client.ts` (`saidAfterKindHeld`).
 */
export type SaidAfterKind = SaidAfter;

/** What was said to one of a step's tries: the engine's entry, and the try whose task it is on. */
export type SaidTo = Said & { try: number };

/**
 * Whether words said to the step `name` now are kept for its first try rather than said to a session: nothing of it is filed — no task,
 * and no try behind it. Pure. `sayRefusal` still judges a cancelled or pruned run, and a step the run does not have.
 * @param run The run whose step's record is read.
 * @param name The step the words are said to.
 */
export const saidAhead = (run: Run, name: string) => {
  const step = run.steps[name];
  return step !== undefined && !step.taskId && !step.tries?.length;
};

/**
 * The words said to the step `name` before anything of it was filed, in the order said, while it is on its first try or has none: what
 * that try's brief carries, the list counts and the run's object serves. None once a try is behind it: they were that try's. Pure.
 * @param run The run whose record keeps them.
 * @param name The step they were said to.
 * @public tsverify proves it through this export.
 */
export const keptBefore: KeptBefore = (run, name) => {
  const step = Object.hasOwn(run.steps, name) ? run.steps[name] : undefined;
  if (step?.tries?.length || run.saidBefore === undefined || !Object.hasOwn(run.saidBefore, name)) return [];
  return run.saidBefore[name] ?? [];
};

/**
 * Why `nemia say` will not hand a step's session words, as the kind of refusal, its cause code and words that say what to do instead — or
 * null, when the engine may be asked, or the words kept for a step nothing of which is filed (`saidAhead`). Pure. A step the run does
 * not have is a `NotFound` (`FieldValueNotFound`); the rest are `Conflict`s: `RunCancelled`, `RunPruned`, `NoSession` and
 * `SessionEnded`, as the contract's laws say.
 *
 * The package's own refusals, before the engine is asked: a step the run does not have; a cancelled run, whose sessions are being stopped;
 * a step with no task filed whose tries are behind it (sent back, or a round to be filed again), where no session is there to hear and no
 * first try is left to carry them; and a step whose current try's task has settled, where no session is running to hear anything — words
 * for such a step go into its next try's brief, with `nemia retry --message`. A step nothing of which is filed yet is no refusal, nor is it
 * the engine's: its words are kept for its first try (`saidAhead`), unless the run was pruned, which files nothing until a retry brings its
 * worktree back. Nor is one filed whose session has not begun, waiting for a slot for instance: the engine keeps its words for that
 * session. Everything else about the session — words that are empty, a harness with no way in, a session its harness does not list — is the
 * engine's to refuse, in its own words (`Engine.say`). A settled step of a pruned or a held run is told that the try that would carry the
 * words comes first (`pastPrune`), or is refused while the hold stands (`heldRefusal`).
 * @param steps The workflow the run is judged by: the steps it has.
 * @param run The run whose step is said to.
 * @param name The step the words are said to.
 * @param phase The phase of the step's current try's task (`unknown` where none is filed): whether it has settled.
 */
export const sayRefusal: SayRefusal = (steps, run, name, phase) => {
  const step = Object.hasOwn(run.steps, name) ? run.steps[name] : undefined;
  if (!steps.some((s) => s.name === name) || !step) {
    const message = `${run.id} has no step "${name}" — its steps are ${steps.map((s) => s.name).join(', ')}.`;
    return { kind: 'NotFound', cause: 'FieldValueNotFound', message };
  }
  if (run.cancelledAt) {
    const message = `${run.id} was cancelled at ${run.cancelledAt}: its sessions are being stopped, not steered, and a cancelled run files nothing more. Start a new run for the work with nemia start.`;
    return { kind: 'Conflict', cause: 'RunCancelled', message };
  }
  const taskId = step.taskId;
  if (!taskId && run.pruned) {
    const message = `${name} has not been filed, and ${run.id} was ${prunedWords(run.pruned)}. ${pastPrune(run)}`;
    return { kind: 'Conflict', cause: 'RunPruned', message };
  }
  if (!taskId) {
    if (saidAhead(run, name)) return null;
    const message = `${name} has no session to hear anything: try ${tryOf(run, name) - 1} is behind it and its next try is not filed yet, which is handed no words said before. Say them once that try runs: nemia get runs ${run.id}.`;
    return { kind: 'Conflict', cause: 'NoSession', message };
  }
  if (phase === 'succeeded' || phase === 'failed' || phase === 'stopped') {
    const settled = `${name} is not running: try ${tryOf(run, name)}'s task settled \`${phase}\`, so no session of it is there to hear anything.`;
    if (run.pruned)
      return {
        kind: 'Conflict',
        cause: 'RunPruned',
        message: `${settled} ${run.id} was ${prunedWords(run.pruned)}. ${pastPrune(run)}`,
      };
    const held = holdOf(run);
    if (held) {
      const message = `${settled} Words for the step go into its next try's brief, and no try is filed while ${run.id} is ${holdWord(heldOn(held))}: say them once the hold lifts, or lift it first: nemia hold ${run.id} --off.`;
      return { kind: 'Conflict', cause: 'SessionEnded', message };
    }
    const message = `${settled} Words for the step go into its next try's brief, where it may be tried again (nemia decide ${run.id} says): nemia retry ${run.id} ${name} --message "<words>".`;
    return { kind: 'Conflict', cause: 'SessionEnded', message };
  }
  return null;
};

/**
 * How `nemia get runs` notes a step whose current try a person said something to (`nemia say`): `said to 2×`. Empty when nobody did.
 * @param times How many times a person said something to the step's current try.
 */
export const saidWord = (times: number) => (times > 0 ? `said to ${times}×` : '');

/**
 * How `nemia get runs` notes a step said to before a session of its current try ran (`nemia say`, kept for its brief): `said to 2× before
 * it ran`. Empty when nobody did.
 * @param times How many times a person said something to the step before that session began.
 */
export const saidBeforeWord = (times: number) => (times > 0 ? `said to ${times}× before it ran` : '');

/**
 * Whether the factory said the words, to tell a session at work its changed rules (`tellRules`), and no person or agent did.
 * @param said The engine's entry as journalled, whose `actor` says who spoke.
 */
export const saidByFactory = (said: Pick<Said, 'actor'>) => said.actor?.kind === 'factory';

/**
 * How `nemia get runs` notes a step whose current try its factory told its changed rules: `told new rules 1×`. Empty when it was told
 * none.
 * @param times How many times the factory told the step's current try its new rules.
 */
export const rulesToldWord = (times: number) => (times > 0 ? `told new rules ${times}×` : '');

/**
 * What `nemia decide` prints under a step, before its closeout: each thing a person said to its sessions while they ran (`nemia say`), in
 * the order given — when, to which try, and to which attempt where it was not the first, or for which try they were kept (`ahead`) — and
 * the words as data, in a fence longer than any run of backticks in them (`fenced`), as a try's brief carries an answer: words that read as
 * a heading or a command are shown as what was said. What the step's factory told it of its changed rules is one line, without the words:
 * the rules are the factory's to read. Pure. None when nothing was said, so the screen of a step nobody spoke to is what it
 * was.
 * @param said What a person said to the step's sessions, in the order given: when, to which try and attempt, whether kept ahead of it, and
 * the words.
 */
export function saidLines(said: readonly SaidTo[]) {
  return said.flatMap((s) => {
    const to = `try ${s.try}${s.attempt > 1 ? `, attempt ${s.attempt}` : ''}, at ${s.at}`;
    if (saidByFactory(s)) return [`the factory's new rules ${s.ahead ? 'kept for' : 'told to'} ${to}`];
    return [`${s.ahead ? 'kept for' : 'said to'} ${to}:`, ...fenced(s.text, 'text')];
  });
}

/**
 * Who the words `text` a step's journal holds are from, and the words without their frame: an agent's where they stand in the frame
 * `framedFor` writes (`AGENT_OPENS`, a name up to the first `AGENT_WRITES`, which may hold a space as an agent's name may, then that
 * phrase), the person's as journalled otherwise — every say from before words were framed among them. Pure: read back each time,
 * nothing kept beside the journal.
 *
 * Two of its tests hold of every text the others pass, and are made so the verifier need not prove them of `indexOf` and `slice`: that
 * the name, cut at the first `AGENT_WRITES`, holds none; and that the frame written again around the name and the words is the text.
 * @param text The words as the step's journal holds them.
 */
export const saidBy: SaidBy = (text) => {
  const asJournalled = { from: { kind: 'person' }, words: text } as const;
  if (!text.startsWith(AGENT_OPENS)) return asJournalled;
  const rest = text.slice(AGENT_OPENS.length);
  const end = rest.indexOf(AGENT_WRITES);
  if (end <= 0) return asJournalled;
  const name = rest.slice(0, end);
  if (name.includes(AGENT_WRITES)) return asJournalled;
  const after = rest.slice(end);
  if (!after.startsWith(AGENT_WRITES)) return asJournalled;
  const words = after.slice(AGENT_WRITES.length);
  if (AGENT_OPENS + name + AGENT_WRITES + words !== text) return asJournalled;
  return { from: { kind: 'agent', name }, words };
};

/**
 * A said as the run's step status shows it (`objects`' `Said`): the engine's entry as journalled, with who wrote it (`from`) and its
 * words without the frame (`words`) where an agent did; the person's unchanged, no key added. Pure.
 * @param said The engine's entry as journalled, its words in `text`.
 */
export function saidOf<S extends { text: string }>(said: S) {
  const by = saidBy(said.text);
  return by.from.kind === 'agent' ? { ...said, from: by.from, words: by.words } : said;
}
