/**
 * A run's lifecycle events, pure: the occurrences its record and its status show now (`runShown`), which of them a pass writes and what
 * the run's row keeps of them (`runEventsDue`, proved by `contracts/run-events-due.contract.ts`), and the feed's line of each
 * (`runEventLine`). They are a program's to follow, under the versioned promise of objects' `LIFECYCLE_EVENTS`, apart from the lines
 * written for a person: nothing here reads the feed.
 *
 * What happened is read off the run's record, which keeps every try behind the one a step is on, so a try started and one sent back stay
 * shown for ever; a closeout and a verdict are shown while the step is on their try, and the pass that reads them tells them before it
 * files the next. What stands is read off the run's status and its steps' reasons.
 */
import { LIFECYCLE_EVENTS, LIFECYCLE_VERSIONS, type LifecycleEvent } from 'objects';
import type { KeysKept, RunEventsDue, RunFact, RunTold } from '../../contracts/run-events-due.contract.ts';
import { checksPhase } from '../check/index.ts';
import { lifecycleOf, LINE_WORDS, PHASE_OF, REASON_OF, upgraded, type FeedWords, type Reason, type RunLine } from '../feed/index.ts';
import { checkAlone, refusedCheck, tryOf, type Run, type StepRecord } from '../record/record.ts';
import { hasChecks, type StepSpec } from '../step/step.ts';
import type { Assessment, AssessRead } from '../tick/assess.ts';
import { hasStarted } from '../wait/wait.ts';

/** Every lifecycle event this release tells of a run, of whatever version. */
const KNOWN_EVENTS: readonly LifecycleEvent[] = [...new Set(LIFECYCLE_VERSIONS.flatMap((version) => LIFECYCLE_EVENTS[version]))];

/**
 * The keys kept of what happened: every one held, then each shown now that was not.
 * @param held The keys the row held.
 * @param shown The keys of what the run shows now.
 * @public
 */
export const keysKept: KeysKept = (held, shown) => [...held, ...shown.filter((key) => !held.includes(key))];

/**
 * Which occurrences a pass writes, and what the run's row keeps after it.
 * @param known The events this release tells.
 * @param told What the run's row keeps, null for a run with none: made before events were told.
 * @param facts The occurrences the run shows now, each under a key of its own.
 */
export const runEventsDue: RunEventsDue = (known, told, facts) => {
  const happened = facts.filter((f) => !f.standing).map((f) => f.key);
  return {
    write:
      told === null
        ? []
        : facts.filter((f) => told.tells.includes(f.event) && !(f.standing ? told.standing.includes(f.key) : told.said.includes(f.key))),
    told: {
      tells: [...known],
      said: told === null ? happened : keysKept(told.said, happened),
      standing: facts.filter((f) => f.standing).map((f) => f.key),
    },
  };
};

/** What a new run's row keeps: every event this release tells, and nothing told yet, so the run tells each from its start. */
export const untold = () => runEventsDue(KNOWN_EVENTS, null, []).told;

/** One occurrence with what its line says of it: the step it is of and the step's try, and what follows its words. */
export type Occurrence = RunFact & {
  readonly event: LifecycleEvent;
  readonly step?: string;
  readonly try?: number;
  readonly note?: string;
};

/**
 * What a run shows on a pass: its occurrences, and those a hold covers (`covered`), told only where they stood before it was put.
 */
export type RunShown = { readonly occurrences: readonly Occurrence[]; readonly covered: readonly Occurrence[] };

/** What a pass read of a run that its occurrences are worked out from. */
type PassRead = Pick<AssessRead, 'steps' | 'phaseOf' | 'verdictOf'>;

/** One occurrence of a step's try that happened, under the step, the try and `what` it is one of. */
const happened = (event: LifecycleEvent, what: string, step: string, tried: number) =>
  ({ key: `${what}/${step}/${tried}`, event, standing: false, step, try: tried, note: `try ${tried}` }) satisfies Occurrence;

/** Whether a try, as the record keeps it, was filed: its session or its command, or the checks a step that runs neither waits on. */
const wasFiled = (tried: Pick<StepRecord, 'taskId' | 'check'>) => tried.taskId !== null || tried.check !== undefined;

/**
 * The tries of a step that started and those its work was sent back for, off the tries its record keeps. A try whose checks alone were run
 * again started nothing. A try was sent back where its loop went round again or merged the base, for the step the loop goes back to, or
 * where a person sent the work back from its gate (`EarlierTry.sentBack`).
 */
function triesOf(step: StepSpec, record: StepRecord, steps: readonly StepSpec[]) {
  const behind = record.tries ?? [];
  const target = steps.some((s) => s.loop === step.name);
  return [...behind, record].flatMap((tried, i) => {
    const before = behind[i - 1];
    const looped = before?.cause === 'round' || before?.cause === 'merge';
    const back = looped ? target : before?.sentBack !== undefined;
    return [
      ...(back ? [happened('StepSentBack', 'StepSentBack', step.name, i + 1)] : []),
      ...(wasFiled(tried) && !checkAlone(before?.cause) ? [happened('StepStarted', 'StepStarted', step.name, i + 1)] : []),
    ];
  });
}

/**
 * The verdict of a step's checks on the try it is on, where they came to one together: passed, or refused. One key for both, so a try has
 * one verdict; none for checks still running, or that ended with no verdict.
 */
function verdictOn(step: StepSpec, record: StepRecord, run: Run, read: PassRead) {
  if (!hasChecks(step) || record.check === undefined) return [];
  const phase = checksPhase(record.check, read.phaseOf);
  const tried = tryOf(run, step.name);
  if (phase === 'succeeded') return [happened('StepCheckPassed', 'StepChecked', step.name, tried)];
  return refusedCheck(phase, read.verdictOf(step.name)) ? [happened('StepCheckFailed', 'StepChecked', step.name, tried)] : [];
}

/** Whether the step's own word, a gate's wait aside, is that its session ended with no closeout the run accepts. */
const unsignedNow = (assessed: Pick<Assessment, 'stepWords'>, step: string) => {
  const own = assessed.stepWords.get(step)?.own;
  return own !== undefined && REASON_OF[own].reason === 'Unsigned';
};

/** The closeouts the run accepted of its steps' current turns: read whole, and not one its step still reads `unsigned` for. */
const signedOff = (feed: FeedWords, assessed: Pick<Assessment, 'stepWords'>) =>
  (feed.closeouts ?? [])
    .filter((c) => !('error' in c.read) && !unsignedNow(assessed, c.step))
    .map((c) => happened('StepSignedOff', 'StepSignedOff', c.step, c.try));

/** The run's end as an event, by its status; none while it has not ended. */
const ENDS: Partial<Record<Assessment['status'], LifecycleEvent>> = {
  succeeded: 'RunSucceeded',
  failed: 'RunFailed',
  cancelled: 'RunCancelled',
};

/** Whether a step whose word is `reason` waits on a person, a step that broke aside: the run's own end says that. */
const asksOf = (reason: Reason | undefined) => reason !== undefined && (PHASE_OF as Partial<Record<Reason, string>>)[reason] === 'waiting';

/**
 * The steps that wait on a person now, each under what it asks and the try it asks it on. A step the pass is to try again, or whose loop
 * goes round, waits on nobody.
 */
function waitsOf(run: Run, assessed: Pick<Assessment, 'due'>, feed: FeedWords) {
  const goesOn = new Set([...assessed.due.retry.map((r) => r.step), ...assessed.due.round.flatMap((r) => [r.step, r.target])]);
  return feed.steps
    .filter((s) => asksOf(s.reason) && !goesOn.has(s.name))
    .map((s) => {
      const key = `RunWaiting/${s.name}/${tryOf(run, s.name)}/${s.reason}`;
      return { key, event: 'RunWaiting', standing: true, step: s.name, note: `${s.name}: ${s.word}` } satisfies Occurrence;
    });
}

/**
 * What the run shows now. Under a person's hold nobody is asked and the run's status says the hold alone, so its waits and its end are
 * `covered`: one told before the hold goes on standing, and one reached under it is told once the hold is lifted.
 * @param run The run's record.
 * @param read What the pass read of it: its steps, and where each task and check stands.
 * @param assessed What the pass judged of it.
 * @param feed The pass's words of it, whose reasons say which steps wait and whose closeouts were read.
 */
export function runShown(
  run: Run,
  read: PassRead,
  assessed: Pick<Assessment, 'status' | 'holdUntil' | 'stepWords' | 'due'>,
  feed: FeedWords,
) {
  const tries = read.steps.flatMap((step) => {
    const record = run.steps[step.name];
    return record === undefined ? [] : [...triesOf(step, record, read.steps), ...verdictOn(step, record, run, read)];
  });
  const happenedNow: Occurrence[] = [
    ...(hasStarted(run) ? [{ key: 'RunStarted', event: 'RunStarted', standing: false } as const] : []),
    ...tries,
    ...signedOff(feed, assessed),
  ];
  const waits = waitsOf(run, assessed, feed);
  if (assessed.holdUntil !== undefined && !run.cancelledAt) {
    const ends = (['RunSucceeded', 'RunFailed'] as const).map((event) => ({ key: event, event, standing: true }));
    return { occurrences: happenedNow, covered: [...waits, ...ends] } satisfies RunShown;
  }
  const end = ENDS[assessed.status];
  const ended: Occurrence[] = end === undefined ? [] : [{ key: end, event: end, standing: true }];
  return { occurrences: [...happenedNow, ...waits, ...ended], covered: [] } satisfies RunShown;
}

/**
 * The feed's line of one occurrence, at `at`: about the step on a step's event and about the run on a run's, under the labels a pass
 * stamps the thing with. `RunWaiting` is about the run, and its labels are the waiting step's, which names it.
 * @param run The run's id.
 * @param o The occurrence.
 * @param feed The pass's words of the run, whose labels the line carries.
 * @param at When the pass tells it, an ISO time.
 */
function runEventLine(run: string, o: Occurrence, feed: FeedWords, at: string) {
  const ofStep = o.step === undefined ? undefined : feed.steps.find((s) => s.name === o.step)?.labels;
  const own = o.event === 'RunWaiting' || o.step === undefined ? {} : { step: o.step };
  const lifecycle = lifecycleOf(o.event);
  return upgraded({
    at,
    run,
    ...own,
    word: LINE_WORDS[o.event],
    ...(o.note === undefined ? {} : { note: o.note }),
    labels: ofStep ?? { run, ...feed.labels, ...(o.step === undefined ? {} : { step: o.step }) },
    reason: o.event,
    ...(lifecycle === undefined ? {} : { lifecycle }),
    ...(o.try === undefined ? {} : { try: o.try }),
  }) as RunLine;
}

/**
 * What a pass writes of a run whose row keeps `told`: the lines due, and the row after them. An occurrence a hold covers counts only where
 * the row already holds it. A run with no row, first read under a hold, may have come to any of them before events were told, which its
 * status does not say, so each is kept as standing: none that did is told once the hold is lifted, and those that do not stand then are
 * dropped by the pass that reads it, and told when they come. An end it comes to between that pass and the lift is not told either.
 * @param run The run's id.
 * @param shown What the run shows now (`runShown`).
 * @param told What the run's row keeps, null where it has none.
 * @param feed The pass's words of the run, whose labels each line carries.
 * @param at When the pass tells them, an ISO time.
 */
export function runTelling(run: string, shown: RunShown, told: RunTold | null, feed: FeedWords, at: string) {
  const facts = [...shown.occurrences, ...shown.covered.filter((o) => told === null || told.standing.includes(o.key))];
  const due = runEventsDue(KNOWN_EVENTS, told, facts);
  const keys = new Set(due.write.map((f) => f.key));
  return { told: due.told, lines: facts.filter((o) => keys.has(o.key)).map((o) => runEventLine(run, o, feed, at)) };
}
