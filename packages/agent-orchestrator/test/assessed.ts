/**
 * The builders the tables of `assess` and its neighbours share: a workflow's step, a run record, the engine's phases, and the check
 * that a line names its facts. A test file may not import another (it would run its tests there), so they live here.
 */
import assert from 'node:assert/strict';
import { listing as listed, type ListedPhase, type RepositoryRun, type Run, type TaskPhase } from '../src/run.ts';
import type { StepSpec } from '../src/workflow.ts';
import { feedPhase, feedWords, PHASE_OF, reasonOf } from '../src/feed/index.ts';
import type { ListingInput } from '../src/list/list.ts';
import type { Closeout } from '../src/closeout/closeout.ts';
import { stepBlocker } from '../src/step-ways/step-ways.ts';
import { assess, type AssessRead } from '../src/tick/assess.ts';
import { ACT_WORDS, actArgv, type Blocker } from 'objects';

/** A step of a workflow, waiting on `after`. */
export const step = (name: string, after: string[] = []) =>
  ({ name, kind: 'step', after, body: `do ${name}` }) satisfies StepSpec as StepSpec;

/** `implement → review`, the workflow most rows read. */
export const STEPS = [step('implement'), step('review', ['implement'])];

/** A run record whose steps are filed as `steps` says (a task id, or `null` for not yet filed), with `rest` over it. */
export const run = (steps: Record<string, string | null>, rest: Partial<RepositoryRun> = {}) => {
  const made: RepositoryRun = {
    id: 'r-1',
    repo: '/repo',
    workspace: '/wt',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'add a flag',
    workflowDir: '/wf',
    createdAt: '2026-01-01T00:00:00Z',
    steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, { taskId: v }])),
    ...rest,
  };
  return made;
};

/**
 * The one read of a run `assess` and its readers take (`AssessRead`), as the tables build it: `steps` and `run`, with `partial` over the
 * readers `readersOf` (told.verb.ts) makes of an empty view — no task's phase known, no closeout, nothing asked, no session blocked,
 * nothing spent — and no asks, no standings. Written out here rather than called, since this file is imported before a
 * test sets `WF_ROOT` and a verb's imports read it as they load; `test/one-read.test.ts` holds the two equal. Save each check's verdict,
 * left out (`undefined`) — and a reader given as `undefined` is left out: on an empty view `exitVerdicts` reads every check on the
 * record as `unfinished`, which no table means by leaving it out.
 */
export const aRead = (steps: readonly StepSpec[], r: Run, partial: Partial<Omit<AssessRead, 'steps' | 'run'>> = {}) =>
  ({
    steps,
    run: r,
    ...EMPTY_VIEW,
    asks: [],
    roundAsks: [],
    standings: [],
    ...given(partial),
  }) satisfies AssessRead;

/** `partial` with every key given as `undefined` left out, so a table's left-out reader is the default, as a positional one was. */
const given = <T extends object>(partial: T) =>
  Object.fromEntries(Object.entries(partial).filter(([, v]) => v !== undefined)) as Partial<T>;

/** What `readersOf` reads of a run off an empty view, every task unknown to it (`aRead`'s defaults). */
export const EMPTY_VIEW = {
  phaseOf: () => 'unknown' as const satisfies TaskPhase,
  signedOff: () => undefined satisfies Closeout | undefined,
  asked: () => false as const,
  verdictOf: () => undefined,
  checkKillOf: () => undefined,
  sessionBlocked: () => false,
  spendOf: () => undefined,
} satisfies Pick<AssessRead, 'phaseOf' | 'signedOff' | 'asked' | 'verdictOf' | 'checkKillOf' | 'sessionBlocked' | 'spendOf'>;

/** The engine's phase of each task id, `unknown` for one it does not hold. */
export const phases = (m: Record<string, TaskPhase>) => (id: string) => m[id] ?? ('unknown' as const);

/**
 * That the code said something — a refusal, a line — and that it names each of `facts`: the command, flag or field its fix names,
 * and the ids, steps and counts the behaviour turns on. Never its sentence, whose words are nobody's to check.
 */
export const namesFor = (why: string, said: string | null | undefined, ...facts: string[]) => {
  assert.equal(typeof said, 'string', `${why}: the code said nothing`);
  for (const fact of facts) assert.ok(said!.includes(fact), `${why}: ${JSON.stringify(said)} does not name ${JSON.stringify(fact)}`);
};

/** `namesFor`, where the test's title says why. */
export const names = (said: string | null | undefined, ...facts: string[]) => namesFor('refused', said, ...facts);

/**
 * A refusal of the class `tag`, exit 2, whose `details` name the served object `kind` (and its `name`, where given) and whose first
 * cause is `reason` (on `field` and at `line`, where given; `undefined` for a refusal with no cause, such as a run that is not there):
 * what a caller reads, never the words. For `assert.rejects`.
 */
export const refusedFor =
  (
    tag: string,
    reason: string | undefined,
    about: { kind?: string; name?: string; field?: string; line?: number; fixes?: readonly string[] } = {},
  ) =>
  (
    err: Error & {
      exitCode?: number;
      _tag?: string;
      details?: {
        readonly kind?: string;
        readonly name?: string;
        readonly causes?: readonly { readonly reason: string; readonly field?: string; readonly line?: number }[];
        readonly remedies?: readonly { readonly name: string }[];
      };
    },
  ) => {
    assert.equal(err._tag, tag, err.message);
    assert.equal(err.exitCode, 2, err.message);
    assert.equal(err.details?.causes?.[0]?.reason, reason, err.message);
    if (about.fixes !== undefined)
      assert.deepEqual(
        (err.details?.remedies ?? []).map((one) => one.name),
        about.fixes,
        err.message,
      );
    if (about.kind !== undefined) assert.equal(err.details?.kind, about.kind);
    if (about.name !== undefined) assert.equal(err.details?.name, about.name);
    if (about.field !== undefined) assert.equal(err.details?.causes?.[0]?.field, about.field);
    if (about.line !== undefined) assert.equal(err.details?.causes?.[0]?.line, about.line);
    return true;
  };

/**
 * A refusal of the class `tag`, exit 2, whose `details` name the served object `kind` and `name` and carry no cause: a refusal no
 * reason tells from its neighbours, asserted by what a caller reads of it: `fixes` names each way out it says, none by default. For
 * `assert.rejects`.
 */
export const refusedAbout =
  (tag: string, about: { kind: string; name: string }, fixes: readonly string[] = []) =>
  (err: Error & { exitCode?: number; _tag?: string; details?: { readonly remedies?: readonly { readonly name: string }[] } }) => {
    assert.equal(err._tag, tag, err.message);
    assert.equal(err.exitCode, 2, err.message);
    const { remedies = [], ...named } = err.details ?? {};
    assert.deepEqual(named, about);
    assert.deepEqual(
      remedies.map((one) => one.name),
      fixes,
    );
    return true;
  };

/** A refusal of the class `tag`, exit 2, whose `details` name nothing a caller reads. For `assert.rejects`. */
export const refusedBare = (tag: string) => (err: Error & { exitCode?: number; _tag?: string }) => {
  assert.equal(err._tag, tag, err.message);
  assert.equal(err.exitCode, 2, err.message);
  return true;
};

/**
 * What a refusal is by its codes: its class, exit code and `details`, never its words. Compares two refusals that must be one, or
 * what a face threw with what its program failed with.
 * @param err the refusal, or what was caught in its place.
 */
export const codesOf = (err: unknown) => {
  const { _tag, exitCode, details } = err as {
    _tag?: string;
    exitCode?: number;
    details?: {
      readonly kind?: string;
      readonly name?: string;
      readonly causes?: readonly { readonly reason: string; readonly field?: string }[];
    };
  };
  return { tag: _tag, exitCode, details };
};

/**
 * A run whose implement is on the try after the run's one sign-off nudge, spent: what `retriesDue` leaves an unsigned step to a person
 * on.
 */
export const signedOffOnce = (r: Run) => {
  const made: Run = {
    ...r,
    steps: { ...r.steps, implement: { ...r.steps.implement, tries: [{ taskId: 't0', cause: 'signoff' }] } },
  };
  return made;
};

/**
 * The engine's word as a step's standing reads it: a session that stopped to ask is still at work, and what is not settled runs. What the
 * tables' engine words come to as the one read's phase (`phaseOfView` reads the same off a view).
 */
const settledWord = (phaseOf: (taskId: string) => string) => (taskId: string) => {
  const word = phaseOf(taskId);
  if (word === 'input-required') return 'succeeded' as const satisfies TaskPhase;
  return (
    word === 'succeeded' || word === 'failed' || word === 'stopped' || word === 'unknown' ? word : ('running' as const)
  ) satisfies TaskPhase;
};

/** What the tables hand a listing: its words, and the readers and asks its one read is built of (`listingInput`). */
export type ListedInput = Omit<ListingInput, 'read' | 'assessed'> &
  Partial<Omit<AssessRead, 'steps' | 'run' | 'phaseOf' | 'signedOff' | 'asked'>> & {
    readonly run: Run;
    readonly askedCloseout?: AssessRead['asked'];
  };

/**
 * A listing's input off a table's (`ListedInput`): its one read built by `aRead` from the engine's words (`settledWord`), the closeouts
 * read as the routing reads them (one nobody can read is none), and the session `needs-human` blocked, as `harnessBlocked` reads a view.
 */
export const listingInput = (input: ListedInput) => {
  const { run: r, askedCloseout, verdictOf, asks, roundAsks, spendOf, standings, sessionBlocked, ...rest } = input;
  const signedOff = (name: string) => {
    const c = input.closeoutOf(name);
    return (c && !('error' in c) ? c : undefined) satisfies Closeout | undefined;
  };
  const read = aRead(input.steps, r, {
    phaseOf: settledWord(input.phaseOf),
    signedOff,
    ...(askedCloseout ? { asked: askedCloseout } : {}),
    ...(verdictOf ? { verdictOf } : {}),
    ...(asks ? { asks } : {}),
    ...(roundAsks ? { roundAsks } : {}),
    ...(spendOf ? { spendOf } : {}),
    ...(standings ? { standings } : {}),
    sessionBlocked: sessionBlocked ?? ((taskId) => input.phaseOf(taskId) === 'needs-human'),
  });
  return { ...rest, read } satisfies ListingInput;
};

/** The engine's word as the feed keeps it (`feedPhase`), as the pass hands it to the listing it words for the feed (`wordFeed`). */
const fedWord = (word: ListedPhase) => (word === 'running' ? word : feedPhase(word)) satisfies ListedPhase;

/**
 * `listing`, holding each row's codes to the feed's word for it: a row's `reason` is the reason `reasonOf` reads off the word the feed
 * writes of the step (`feedWords`, over the listing the pass builds with the engine's words as the feed keeps them), and its `phase` the
 * phase of that reason (`PHASE_OF`). So a reason carried where the listing judges the step means what the feed's word meant before it was
 * carried, for every row the tables of `assess` list. The listing `nemia get runs` prints is what it answers.
 */
export const listing = (input: ListedInput) => {
  const l = listed(listingInput(input));
  const fed = listed({ ...listingInput(input), phaseOf: (id) => fedWord(input.phaseOf(id)) });
  const words = feedWords(fed, input.run, { status: 'running' }, input.closeoutOf);
  fed.steps.forEach((row, i) => {
    const word = words.steps[i].word;
    assert.equal(
      row.reason,
      reasonOf({ word }, 'Step'),
      `${row.name}: the row's reason is the one the feed's word ${JSON.stringify(word)} names`,
    );
    assert.equal(l.steps[i].reason, row.reason, `${row.name}: the engine's live words come to the reason the feed's word does`);
    assert.equal(row.phase, PHASE_OF[row.reason], `${row.name}: its phase is its reason's`);
  });
  return l satisfies ReturnType<typeof listed>;
};

/**
 * What stops the step `name` for itself in `read`: its reason and each command its fixes press, as typed. Null where nothing of its own
 * stops it.
 */
export const stopOf = (read: AssessRead, name: string) => {
  const stood = assess(read).stepWords.get(name);
  const step = read.steps.find((x) => x.name === name);
  const blocker = step && stood && stepBlocker(step, stood, read, { namespace: 'default', loop: null });
  return blocker ? { reason: blocker.reason, lines: linesOf(blocker), blocker } : null;
};

/**
 * The words the fix of `blocker` whose command is typed `line` sends: its served act's own command and arguments (`actArgv`), never the
 * line read back. Fails the test where no fix sends that line, or it leaves something to give.
 */
export const argvOf = (blocker: Blocker | undefined, line: string) => {
  const act = blocker?.remedies.flatMap((r) => ('acts' in r ? r.acts : [])).find((a) => a.line === line);
  const argv = act && actArgv(ACT_WORDS, act);
  assert.ok(argv, `no fix sends ${line} whole: ${blocker && linesOf(blocker).join(', ')}`);
  return [...argv] satisfies string[];
};

/** Each command the fixes of `blocker` press, as typed, in the order offered. */
export const linesOf = (blocker: Blocker) => blocker.remedies.flatMap((r) => ('acts' in r ? r.acts.map((a) => a.line) : []));
