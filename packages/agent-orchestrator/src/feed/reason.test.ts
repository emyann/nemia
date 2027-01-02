/**
 * The feed's reason table (`reason.ts`): every word the package writes maps to a reason, the lines that wait on a person are those of the
 * reasons of phase `waiting` and of a step that broke, never a note's, which takes every line a retired wake word woke a subscriber on
 * but a run's that only its note said waits, and every entry of the table is one some word reaches.
 *
 * The fixtures are built from the code's own constants and word-builders wherever there is one — `SLOT_WAIT`, `slotWord`, `PAUSE_WAIT`,
 * `waitWord`, `holdWord`, `waitingWords`, `REMOVED`, `DENIED` — and the statuses are keyed by their unions
 * (`Record<Assessment['status'], …>`, `Record<StepStatus, …>`), so a status added anywhere fails this file's typecheck rather than
 * falling silently to `Unknown`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  codesOf,
  DENIED,
  isOnce,
  kindsOf,
  messageOf,
  reasonOf,
  REASON_CODES,
  sourceOf,
  typeOf,
  waitsOf,
  REMOVED,
  type InvolvedKind,
  type Reason,
  LINE_SOURCES,
} from './reason.ts';
import { LIFECYCLE_EVENTS, LIFECYCLE_VERSIONS } from 'objects';
import { lifecycleOf, LINE_WORDS } from './reason.ts';
import { upgraded, type FeedLine } from './feed.ts';
import { FORMER_REASONS } from '../former-reason/former-reason.ts';
import { codedStep, PHASE_OF, runCodes, STEP_REASONS, type AnswerVia, type QualifiedStep, type WaitOn } from '../phase/phase.ts';
import { SLOT_WAIT, slotWord } from '../cap/cap.ts';
import { PAUSE_WAIT, pausedWord, waitingWords } from '../list/list.ts';
import { holdWord, waitWord } from '../wait/wait.ts';
import { FORMER_DEFAULT_WAKE, FORMER_NEMIA_WAKE, selectorsOfWake } from '../subscription/index.ts';
import { parseSelectors, selects } from '../watch/selector.ts';
import type { Assessment } from '../tick/assess.ts';
import type { StepStatus } from '../record/record.ts';

/** One fixture: the kind the line is about, the word and note it carries, and the codes the table must name. */
type Case = { kind: InvolvedKind; word: string; note?: string; reason: Reason; on?: WaitOn; via?: AnswerVia };

/** Every word `assess` gives a run, with `(pruned)` beside it as `nemia get runs` says it. Exhaustive over the status union. */
const RUN_STATUS = {
  running: 'Running',
  succeeded: 'Succeeded',
  failed: 'Failed',
  cancelled: 'Cancelled',
  'awaiting approval': 'AwaitingApproval',
  waiting: 'AwaitingAnswer',
} satisfies Record<Assessment['status'], Reason>;

/** Every status a step stands at, in the word `nemia get runs` prints for it. Exhaustive over `StepStatus`. */
const STEP_STATUS = {
  pending: { word: 'pending', reason: 'Pending' },
  running: { word: 'running', reason: 'Running' },
  blocked: { word: 'blocked', reason: 'AwaitingAnswer', via: 'closeout' },
  unsigned: { word: 'unsigned', reason: 'Unsigned' },
  checking: { word: 'checking', reason: 'Checking' },
  verified: { word: 'verified ✓', reason: 'CheckPassed' },
  unverified: { word: 'unverified', reason: 'Unknown' },
  'awaiting approval': { word: 'awaiting approval', reason: 'AwaitingApproval' },
  exhausted: { word: 'rounds exhausted', reason: 'AwaitingRound' },
  'over budget': { word: 'over budget $21.00 of $20', reason: 'OverBudget' },
  'budget exhausted': { word: 'budget exhausted ≥$21.00 of $20', reason: 'BudgetExhausted' },
  denied: { word: 'denied', reason: 'Denied' },
  'failed (check)': { word: 'failed ✗ check (exit 1)', reason: 'CheckFailed' },
  failed: { word: 'failed', reason: 'Failed' },
  stopped: { word: 'stopped', reason: 'Stopped' },
  lost: { word: 'lost', reason: 'Failed' },
  skipped: { word: 'skipped (triage: web)', reason: 'Skipped' },
  omitted: { word: 'omitted · failed ✗ check (exit 1)', reason: 'Omitted' },
  sent: { word: 'sent → r-1-handoff', reason: 'Sent' },
  joining: { word: 'joining', reason: 'Waiting', on: 'parts' },
  'part stopped': { word: 'part stopped', reason: 'AwaitingPart' },
  joined: { word: 'joined', reason: 'Succeeded' },
} satisfies Record<StepStatus, { word: string; reason: Reason; on?: WaitOn; via?: AnswerVia }>;

/** What the engine's word for a task comes to in the feed (`feedPhase`), and the two words `listing` writes in its place. */
const PHASE_WORDS: readonly Case[] = [
  { kind: 'Step', word: 'pending', reason: 'Pending' },
  { kind: 'Step', word: 'running', reason: 'Running' },
  { kind: 'Step', word: 'succeeded', reason: 'Succeeded' },
  { kind: 'Step', word: 'failed', reason: 'Failed' },
  { kind: 'Step', word: 'stopped', reason: 'Stopped' },
  { kind: 'Step', word: 'unknown', reason: 'Unknown' },
  { kind: 'Step', word: 'needs-human', reason: 'AwaitingAnswer', via: 'session' },
  { kind: 'Step', word: `needs-human: ${waitingWords('permission prompt')}`, reason: 'AwaitingAnswer', via: 'session' },
  { kind: 'Step', word: 'input-required', reason: 'Unknown' },
  { kind: 'Step', word: 'unverified', reason: 'Unknown' },
];

/** What a step's closeout adds after its word (`listing`), on the words the real feed carries them on. */
const SAID_WORDS: readonly Case[] = [
  { kind: 'Step', word: 'This step filed no card.', reason: 'Sent' },
  { kind: 'Step', word: 'This step started no run.', reason: 'Sent' },
  { kind: 'Step', word: 'succeeded · done', reason: 'Succeeded' },
  { kind: 'Step', word: 'unverified · done', reason: 'Succeeded' },
  { kind: 'Step', word: 'input-required · done', reason: 'Succeeded' },
  { kind: 'Step', word: 'unsigned · done', reason: 'Unsigned' },
  { kind: 'Step', word: 'input-required · BLOCKED', reason: 'AwaitingAnswer', via: 'closeout' },
  { kind: 'Step', word: 'succeeded · BLOCKED', reason: 'AwaitingAnswer', via: 'closeout' },
  { kind: 'Step', word: 'unverified · BLOCKED', note: 'needs: whose call is it', reason: 'AwaitingAnswer', via: 'closeout' },
  { kind: 'Step', word: 'unverified · closeout unreadable', reason: 'UnreadableCloseout' },
];

/** Every wait a step's word says, each from the code that words it. */
const WAIT_WORDS: readonly Case[] = [
  { kind: 'Step', word: SLOT_WAIT, reason: 'Waiting', on: 'limit' },
  { kind: 'Step', word: slotWord({ inFlight: 1, cap: 2 }), reason: 'Waiting', on: 'limit' },
  { kind: 'Step', word: PAUSE_WAIT, note: 'its check is filed on nemia resume', reason: 'Waiting', on: 'pause' },
  { kind: 'Step', word: waitWord([{ run: 'r-2' }]), reason: 'Waiting', on: 'run' },
  { kind: 'Step', word: waitWord([{ run: 'r-2' }, { run: 'r-3' }]), reason: 'Waiting', on: 'run' },
  { kind: 'Step', word: 'awaiting condition', reason: 'AwaitingCondition' },
];

/**
 * The words an older package wrote, which a feed it kept still says: a step not filed was `waiting`, and a run stopped on a
 * person `blocked`.
 */
const FORMER_WORDS: readonly Case[] = [
  { kind: 'Step', word: 'waiting', reason: 'Pending' },
  { kind: 'Run', word: 'blocked', reason: 'AwaitingAnswer' },
];

/** A run's own lines: its statuses, pruned and not, a hold, who it waits on, and the word of a run the store no longer has. */
const RUN_LINES: readonly Case[] = [
  ...Object.entries(RUN_STATUS).flatMap(
    ([word, reason]) =>
      [
        { kind: 'Run', word, reason },
        { kind: 'Run', word: `${word} (pruned)`, reason },
      ] satisfies Case[],
  ),
  { kind: 'Run', word: REMOVED, reason: 'Removed' },
  { kind: 'Run', word: 'running', note: holdWord([{ run: 'r-2' }]), reason: 'Waiting', on: 'run' },
  { kind: 'Run', word: 'running', note: holdWord([], { why: 'the base moved', by: 'operator' }), reason: 'Waiting', on: 'run' },
  { kind: 'Run', word: 'running', note: 'waiting on you: approve plan', reason: 'Running' },
  { kind: 'Run', word: 'awaiting approval', note: 'waiting on you: approve plan', reason: 'AwaitingApproval' },
];

/**
 * The six words the owner named at this slice's design gate, and `answered` beside them, spelled here by hand and not read off
 * `LINE_WORDS`: this file is what holds the code to the words, so a word reworded in the table and not here is a case that fails, which
 * is the point. Each of the two runtime faults is a word of the workflow layer's own — `nothing started`, not `unstartable`; `session
 * lost`, not `lost`.
 */
const ACT_WORDS: readonly Case[] = [
  { kind: 'Step', word: 'approved', note: 'try 2 · at 2026-10-16T04:00:00.000Z', reason: 'Approved' },
  { kind: 'Step', word: 'answered', note: 'try 2 · at 2026-10-16T04:00:00.000Z', reason: 'Answered' },
  { kind: 'Run', word: 'cancel asked', note: 'at 2026-10-16T04:00:00.000Z', reason: 'CancelAsked' },
  { kind: 'Run', word: 'hold put', note: 'since 2026-10-16T04:00:00.000Z', reason: 'HoldPut' },
  { kind: 'Run', word: 'hold lifted', note: 'since 2026-10-16T04:00:00.000Z', reason: 'HoldLifted' },
  { kind: 'Step', word: 'nothing started', note: 'try 1', reason: 'SpawnFailed' },
  { kind: 'Step', word: 'session lost', note: 'try 3', reason: 'SessionLost' },
];

/**
 * The one-shot a tool denial writes, the one a step's closeout read writes — `closed out`, spelled here by hand as the owner named it —
 * the one a pinned run behind its files writes — `revisions behind`, the kinds behind in its note — and the one line a daemon writes.
 */
const ONE_SHOTS: readonly Case[] = [
  { kind: 'Step', word: 'closed out', note: 'try 2', reason: 'ClosedOut' },
  { kind: 'Run', word: 'revisions behind', note: 'agent coder: rev 5, now 6 · skill look: rev 1, now 3', reason: 'RevisionsBehind' },
  { kind: 'Step', word: `${DENIED}Bash(grep)`, note: 'try 2', reason: 'ToolDenied' },
  { kind: 'Step', word: `${DENIED}Skill(look)`, note: 'try 1', reason: 'ToolDenied' },
  { kind: 'Step', word: 'not checked: Bash(make)', note: 'try 1', reason: 'ToolUnchecked' },
  { kind: 'Daemon', word: 'daemon started', note: 'first daemon on this store', reason: 'DaemonStarted' },
];

/** A run's assignee as the feed words it: put and given back by a person, and the lapse by the tick, which judges it. */
const ASSIGNEE_LINES: readonly Case[] = [
  { kind: 'Run', word: 'assigned', note: 'since 2026-10-16T04:00:00.000Z', reason: 'AssigneePut' },
  { kind: 'Run', word: 'given back', note: 'since 2026-10-16T04:00:00.000Z', reason: 'AssigneeGivenBack' },
  { kind: 'Run', word: 'assignee ran out', note: 'since 2026-10-16T04:00:00.000Z', reason: 'AssigneeLapsed' },
];

/**
 * The words the store's lines say, spelled here by hand as the owner named them: `store paused` and `store resumed`, each with the
 * moment the pause was put as its note, `not ready` and `ready`,
 * the store's readiness, the first with each missing piece a run waits on and its fix as its note, and `left running, ended`, the
 * processes of a finished run the daemon's teardown sweep ended, the run and each process in its note, and the files no run names, found
 * and removed.
 */
const STORE_LINES: readonly Case[] = [
  { kind: 'Store', word: 'store paused', note: 'since 2026-10-16T04:00:00.000Z', reason: 'StorePaused' },
  { kind: 'Store', word: 'store resumed', note: 'since 2026-10-16T04:00:00.000Z', reason: 'StoreResumed' },
  { kind: 'Store', word: 'not ready', note: 'mise: nemia doctor fix mise', reason: 'NotReady' },
  { kind: 'Store', word: 'ready', note: 'every piece a run waits on is in place', reason: 'Ready' },
  { kind: 'Store', word: 'definition behind', note: 'her session runs an older definition', reason: 'NemiaOutdated' },
  { kind: 'Store', word: 'definition current', note: 'her session runs the built-in definition', reason: 'NemiaCurrent' },
  {
    kind: 'Store',
    word: 'left running, ended',
    note: 'r-1 had finished, and a process it started still ran: pid 4242 (node)',
    reason: 'LeftEnded',
  },
  { kind: 'Store', word: 'folders to go', note: 'r-1: its work folder, 4 KB, is removed after 2027-01-07 10:00 UTC', reason: 'FoldersDue' },
  { kind: 'Store', word: 'folders gone', note: 'r-1: its work folder went, 4 KB', reason: 'FoldersGone' },
  { kind: 'Store', word: 'nemia not kept', note: 'file: the runtime refused the task', reason: 'NemiaUnkept' },
  { kind: 'Store', word: 'stray files found', note: '1, 5 B in all: checks/ae_x.closeout.json', reason: 'StrayFilesFound' },
  { kind: 'Store', word: 'stray files removed', note: '1, 5 B in all: checks/ae_x.closeout.json', reason: 'StrayFilesRemoved' },
];

/** The word a call no role granted says, on a step it was made in and on the store where it was made in no run: the api's deed. */
const UNGRANTED_LINES: readonly Case[] = [
  { kind: 'Step', word: 'ungranted', note: 'agent implement: get runs r-1', reason: 'Ungranted' },
  { kind: 'Store', word: 'ungranted', note: 'program land: list runs · 2026-12-03', reason: 'Ungranted' },
];

/**
 * The eight words a factory's lines say, spelled by hand as the owner named them: its conflicts', each with its `ConflictsPending`
 * condition's message, its library adds', a card's clash, begun and ended, and a card's stalled wait, begun and ended.
 */
const FACTORY_LINES: readonly Case[] = [
  { kind: 'Factory', word: 'conflicts pending', note: 'agents/coder.md: choose one', reason: 'ConflictsPending' },
  { kind: 'Factory', word: 'conflicts settled', note: 'merged', reason: 'ConflictsSettled' },
  { kind: 'Factory', word: 'library add missing', note: 'Skill notes is no longer in the library', reason: 'AddsMissing' },
  { kind: 'Factory', word: 'library adds resolved', reason: 'AddsResolved' },
  { kind: 'Factory', word: 'triggers clash', note: 'card both-ways waits: triggers bugs, ready', reason: 'TriggersClash' },
  { kind: 'Factory', word: 'clash settled', note: 'card both-ways clashes no more', reason: 'ClashSettled' },
  { kind: 'Factory', word: 'card wait stalled', note: 'card b-2 waits on a-1, which is missing', reason: 'CardWaitStalled' },
  { kind: 'Factory', word: 'card wait freed', note: 'card b-2 waits on no card a person must free', reason: 'CardWaitFreed' },
];

/**
 * The six words a proposal's lines say, spelled by hand as the owner named them: it waits for a yes, a person's or an agent's answer, and
 * what came of a yes: applied, not applied, or lapsed.
 */
const PROPOSAL_LINES: readonly Case[] = [
  { kind: 'Proposal', word: 'awaiting approval', note: 'Plan it twice', reason: 'AwaitingApproval' },
  { kind: 'Proposal', word: 'approved', note: 'Plan it twice · by owner', reason: 'Approved' },
  { kind: 'Proposal', word: 'declined', note: 'Plan it twice · by owner', reason: 'Declined' },
  { kind: 'Proposal', word: 'applied', note: 'Plan it twice', reason: 'Applied' },
  { kind: 'Proposal', word: 'not applied', note: 'Plan it twice', reason: 'NotApplied' },
  { kind: 'Proposal', word: 'approval lapsed', note: 'Plan it twice', reason: 'ApprovalLapsed' },
];

/** A parked step's words (`pausedWord`): paused between two calls, after the call it stopped after, or with the call it cut. */
const PAUSED_WORDS: readonly Case[] = [
  { kind: 'Step', word: pausedWord({}), reason: 'Paused' },
  { kind: 'Step', word: pausedWord({ after: 'Read' }), reason: 'Paused' },
  { kind: 'Step', word: 'paused after its call to Read', reason: 'Paused' },
  { kind: 'Step', word: pausedWord({ cut: 'Bash' }), reason: 'Paused' },
];

/** The lifecycle events' words, each under the reason it is promised by. */
const LIFECYCLE_LINES: readonly Case[] = LIFECYCLE_EVENTS.v1.map((reason) => ({
  kind: reason.startsWith('Step') ? 'Step' : 'Run',
  word: LINE_WORDS[reason],
  reason,
}));

/** Every word the package can write, each with the reason the table must name for it. */
const CASES: readonly Case[] = [
  ...RUN_LINES,
  ...LIFECYCLE_LINES,
  ...Object.values(STEP_STATUS).map((codes) => ({ kind: 'Step', ...codes }) satisfies Case),
  ...PHASE_WORDS,
  ...SAID_WORDS,
  ...WAIT_WORDS,
  ...PAUSED_WORDS,
  ...FORMER_WORDS,
  ...ONE_SHOTS,
  ...ACT_WORDS,
  ...ASSIGNEE_LINES,
  ...UNGRANTED_LINES,
  ...STORE_LINES,
  ...FACTORY_LINES,
  ...PROPOSAL_LINES,
];

/**
 * The retired prose rule, kept here as this file's yardstick: whether `line` held a word of `wake` in its word, or leading a part of its
 * note, whatever the case — the prose a subscription's filter was matched on before it took selectors. It is what the conversion of a
 * stored wake list (`selectorsOfWake`) is held equal to below; deleted as dead code, the old-versus-new equivalence goes with it and
 * nothing refuses a wrong table entry in `former-wake.ts`.
 */
function wokenByFormerWake(line: FeedLine, wake: readonly string[]) {
  const word = line.word.toLowerCase();
  const notes = (line.note ?? '').split(' · ').map((part) => part.trim().toLowerCase());
  return wake.map((w) => w.toLowerCase()).some((w) => word.includes(w) || notes.some((part) => part.startsWith(w)));
}

/** One fixture as the tick writes it to the feed: a signed line of its run, of its step, of the store, or of a proposal. */
const lineOf = (c: Case) =>
  (c.kind === 'Store'
    ? upgraded({
        at: '2026-10-16T04:00:00.000Z',
        store: 'store',
        word: c.word,
        ...(c.note !== undefined ? { note: c.note } : {}),
      })
    : upgraded({
        at: '2026-10-16T04:00:00.000Z',
        ...(c.kind === 'Proposal' ? { proposal: 'set-1' } : { run: 'r-1', ...(c.kind === 'Step' ? { step: 'plan' } : {}) }),
        word: c.word,
        ...(c.note !== undefined ? { note: c.note } : {}),
      })) satisfies FeedLine;

/** Whether the selectors a stored wake list converts to take `line`. */
const takenByConverted = (wake: readonly string[], line: FeedLine) => selects(parseSelectors(selectorsOfWake(wake).selectors), line);

describe('reasonOf names a reason for every word the package writes, only of a kind the table gives it, and every entry is one some word reaches', () => {
  test('every word the package writes maps to a reason, and what qualifies it', () => {
    for (const c of CASES) {
      const said = { word: c.word, ...(c.note !== undefined ? { note: c.note } : {}) };
      const codes = { reason: c.reason, ...(c.on ? { on: c.on } : {}), ...(c.via ? { via: c.via } : {}) };
      assert.deepEqual(codesOf(said, c.kind), codes, `${c.kind} ${JSON.stringify(c.word)} ${JSON.stringify(c.note ?? '')}`);
      assert.equal(reasonOf(said, c.kind), c.reason);
    }
  });
  test("a factory's word no rule names is Unknown, never another kind's code", () => {
    assert.equal(reasonOf({ word: 'conflicts reworded' }, 'Factory'), 'Unknown');
  });
  test('a reason of the table is a lifecycle event of the version it says exactly where that version promises it', () => {
    const promised = new Map<string, string>(LIFECYCLE_VERSIONS.flatMap((v) => LIFECYCLE_EVENTS[v].map((reason) => [reason, v] as const)));
    for (const reason of REASON_CODES) assert.equal(lifecycleOf(reason), promised.get(reason), reason);
  });
  test('a reason is only named of a kind the table gives it', () => {
    for (const c of CASES) assert.ok(kindsOf(c.reason).includes(c.kind), `${c.reason} is not a reason of a ${c.kind}`);
  });
  test("every entry of the table is one some word reaches, or a run's first waiting step's reason (`runCodes`)", () => {
    const reached = new Set(
      CASES.map((c) => `${reasonOf({ word: c.word, ...(c.note !== undefined ? { note: c.note } : {}) }, c.kind)}/${c.kind}`),
    );
    for (const reason of STEP_REASONS.filter((r) => PHASE_OF[r] === 'waiting'))
      reached.add(
        `${runCodes('waiting', null, [codedStep(reason === 'AwaitingAnswer' ? { reason, via: 'session' } : ({ reason } as QualifiedStep))]).reason}/Run`,
      );
    const entries = REASON_CODES.flatMap((reason) => kindsOf(reason).map((kind) => `${reason}/${kind}`));
    assert.equal(
      entries.length,
      92,
      "the table the owner named has 92 entries: an answer that sends work on with words adds one (Answered), the lifecycle events add ten, a proposal's lines add six (AwaitingApproval, Approved, Declined, Applied, NotApplied, ApprovalLapsed), a join's stopped part adds two (AwaitingPart, of the run and of the step), a run's assignee adds three (AssigneePut, AssigneeGivenBack, AssigneeLapsed), a factory's library adds two of them, a card its triggers clash on two more (TriggersClash, ClashSettled), and a card's stalled wait two more (CardWaitStalled, CardWaitFreed), and a call no role granted two (Ungranted, of a step and of the store), her session's definition two (NemiaOutdated, NemiaCurrent), the keeper's failing beats one (NemiaUnkept), a finished run's folders two (FoldersDue, FoldersGone), a call nobody judged one (ToolUnchecked), a step the run goes on without one (Omitted), and the files no run names two (StrayFilesFound, StrayFilesRemoved)",
    );
    assert.equal(REASON_CODES.length, 76, 'of 76 distinct codes');
    assert.deepEqual(
      entries.filter((entry) => !reached.has(entry)),
      [],
      'a table entry no fixture reaches is a code nothing can write, or a word the fixture is missing',
    );
  });
});

/** The reasons that wait on a person, by the card that split a wait on a person from a wait on a thing: phase `waiting`, and a step
 * broke. */
const PERSON = [
  'AwaitingApproval',
  'AwaitingAnswer',
  'AwaitingRound',
  'AwaitingCondition',
  'AwaitingPart',
  'OverBudget',
  'BudgetExhausted',
  'Unsigned',
  'Denied',
  'Failed',
  'CheckFailed',
];

/** Whether `line` was woken by the retired wake words through its note alone: what no selector reads, and no code says. */
const wokenByNoteAlone = (line: FeedLine) =>
  wokenByFormerWake(line, FORMER_DEFAULT_WAKE) && !wokenByFormerWake({ ...line, note: undefined }, FORMER_DEFAULT_WAKE);

/** The lines a run wrote while a stored list woke by its words: an omitted step's is newer than those lists, and waits on nobody. */
const FORMER_CASES = CASES.filter((c) => c.reason !== 'Omitted');

describe('waitsOf: the lines that wait on a person are those of the Awaiting reasons, the stops beside them and a step broke, never a note', () => {
  test('waits is true of exactly the reasons of phase waiting, and Failed and CheckFailed', () => {
    assert.deepEqual(REASON_CODES.filter(waitsOf).sort(), [...PERSON].sort());
  });
  test('a note that says a person is waited on makes no line wait: only its reason does', () => {
    const line = upgraded({ at: '2026-10-16T04:00:00.000Z', run: 'r-1', step: 'plan', word: 'running', note: 'waiting on you: plan' });
    assert.equal(line.reason, 'Running');
    assert.equal(line.waits, undefined);
  });
  test('every former code is gone from the table, and each converts through FORMER_REASONS', () => {
    const former = ['NeedsHuman', 'Blocked', 'RoundsExhausted', 'WaitingForSlot', 'WaitingForPause', 'Held', 'CheckDenied'];
    for (const code of former) {
      assert.ok(!(REASON_CODES as readonly string[]).includes(code), `${code} is no current code`);
      assert.ok(Object.hasOwn(FORMER_REASONS, code), `${code} is read through FORMER_REASONS`);
    }
  });
  test("Nemia's former wake list converts to selectors that take the waiting lines and a tool denial, and no other line", () => {
    for (const c of CASES) {
      const hers = waitsOf(c.reason) || c.reason === 'ToolDenied';
      assert.equal(takenByConverted(FORMER_NEMIA_WAKE, lineOf(c)), hers, `${c.reason}: ${JSON.stringify(c.word)}`);
    }
    assert.ok(
      CASES.some((c) => c.reason === 'ToolDenied'),
      'a denial is among the fixtures, or the line above proves nothing',
    );
  });
  test('every one of the 256 stored wake lists converts to selectors that take every line it woke on but by a note alone, and more', () => {
    const lines = FORMER_CASES.map(lineOf);
    const subsets = Array.from({ length: 1 << FORMER_NEMIA_WAKE.length }, (_, mask) =>
      FORMER_NEMIA_WAKE.filter((_word, i) => (mask & (1 << i)) !== 0),
    );
    assert.equal(subsets.length, 256);
    assert.deepEqual(
      lines.filter((line) => wokenByNoteAlone(line) && !waitsOf(line.reason!)).map((line) => [line.reason, line.note]),
      [['Running', 'waiting on you: approve plan']],
      'the one line a note alone woke on and no reason waits for: a run still at work beside a step that waits, whose own line wakes',
    );
    let wider = 0;
    for (const wake of subsets)
      for (const [i, line] of lines.entries()) {
        const woken = wokenByFormerWake(line, wake) && !(wokenByNoteAlone(line) && !waitsOf(line.reason!));
        const taken = takenByConverted(wake, line);
        if (woken) assert.ok(taken, `${JSON.stringify(wake)} woke on ${JSON.stringify(CASES[i].word)} and its selectors do not take it`);
        if (taken && !woken) wider++;
      }
    assert.ok(wider > 0, 'waits=person takes the stops the wake words never named: a strict superset, never a narrower one');
  });
});

describe('typeOf, messageOf and sourceOf: how serious a line is, what a person reads of it, and whose deed it is', () => {
  test('a type is the table its reason comes from, and a message is the word and its note', () => {
    assert.equal(typeOf('Failed'), 'Warning');
    assert.equal(typeOf('Running'), 'Normal');
    assert.equal(typeOf('SpawnFailed'), 'Warning', 'a runtime fault is something gone wrong');
    assert.equal(typeOf('SessionLost'), 'Warning');
    assert.equal(
      messageOf({ word: 'awaiting approval', note: 'approve it: nemia approve r-1 plan' }),
      'awaiting approval · approve it: nemia approve r-1 plan',
    );
    assert.equal(messageOf({ word: 'running' }), 'running', 'a word with no note is the message whole');
    assert.equal(messageOf({ word: 'running', note: '' }), 'running', 'and so is an empty note');
    assert.equal(
      messageOf({ word: `${DENIED}Bash(grep)`, note: 'try 2' }),
      'denied: Bash(grep) · try 2',
      "the owner's wording for a denial",
    );
  });
  test("a line's source is the table's, and every source is one some word reaches", () => {
    const reached = new Set(CASES.map((c) => sourceOf(reasonOf({ word: c.word, note: c.note }, c.kind))));
    assert.deepEqual(
      LINE_SOURCES.filter((source) => !reached.has(source)),
      [],
      'a source no fixture reaches is one nothing writes',
    );
  });
  test("a person's act is the person's deed and a runtime fault the runtime's — never the tick's", () => {
    assert.deepEqual(
      ACT_WORDS.map((c) => sourceOf(c.reason)),
      ['person', 'person', 'person', 'person', 'person', 'runtime', 'runtime'],
      "the owner's four verbs are a person's deed and the two faults the runtime's",
    );
    assert.deepEqual(
      ASSIGNEE_LINES.map((c) => [c.reason, sourceOf(c.reason), isOnce(c.reason), typeOf(c.reason), waitsOf(c.reason)]),
      [
        ['AssigneePut', 'person', true, 'Normal', false],
        ['AssigneeGivenBack', 'person', true, 'Normal', false],
        ['AssigneeLapsed', 'tick', true, 'Normal', false],
      ],
      "an assignee is put and given back by a person; its lapse is the tick's own deed, since the pass judges it",
    );
    assert.deepEqual(
      PROPOSAL_LINES.map((c) => [sourceOf(c.reason), typeOf(c.reason)]),
      [
        ['tick', 'Normal'],
        ['person', 'Normal'],
        ['person', 'Normal'],
        ['tick', 'Normal'],
        ['tick', 'Warning'],
        ['tick', 'Warning'],
      ],
      "a proposal's answers are a person's deed, and one that was not applied, or whose approval lapsed, a Warning",
    );
    assert.equal(sourceOf('ToolDenied'), 'runtime', 'a call the harness denied is the runtime telling us');
    assert.equal(sourceOf('DaemonStarted'), 'daemon');
    assert.deepEqual(
      STORE_LINES.map((c) => [sourceOf(c.reason), isOnce(c.reason), typeOf(c.reason), waitsOf(c.reason)]),
      [
        ['person', true, 'Normal', false],
        ['person', true, 'Normal', false],
        ['tick', false, 'Warning', false],
        ['tick', false, 'Normal', false],
        ['tick', false, 'Normal', false],
        ['tick', false, 'Normal', false],
        ['daemon', false, 'Warning', false],
        ['daemon', false, 'Normal', false],
        ['daemon', false, 'Normal', false],
        ['daemon', false, 'Warning', false],
        ['daemon', true, 'Normal', false],
        ['daemon', true, 'Normal', false],
      ],
      "the store's pause and resume are a person's verbs, said once each, the store's readiness the tick's word that stands until it changes, a Warning while a run waits on a missing piece, and the processes a finished run left running, and the keeper's beats that began to fail, the daemon's deeds, each a Warning, as the files no run names it found and removed are, said once each; none waits on anybody",
    );
    assert.equal(sourceOf('Running'), 'tick', "a word the tick judged is the tick's, which is what a reason naming no source is");
  });
});
