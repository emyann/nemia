/**
 * Every word the board says to a person of a step's state, of a run's wait and of how a run ended, in one place: where the board's words
 * differ from the code's (`awaiting-approval` is `waiting`, `unsigned` is `retry`), they are translated here and nowhere else. A state
 * the board names is one word, and its sentence is its meaning, on hover.
 * `status.ts` reads a step's codes into its state, `runWords.ts` and `stepPart.ts` compose; each reads its words from here. No word here is
 * the runtime's: a person hovering over a chip reads what the state means to them, never how it is kept.
 */
import type { AccessMode, CatalogTrust, Program, ProposalPhase } from 'objects';
import type { DutySaid, WorktreeSaid } from '../../contracts/run-owes.contract.ts';
import type { CardState } from './api/inbox.ts';
import type { RunOutcome } from './api/runs.ts';
import type { NodeKind, StepCheck, TryCause, UncheckedReason, WaitOn } from 'objects';

/** A check's verdict: its result, and the code it exited with. */
type CheckVerdict = NonNullable<StepCheck['verdict']>;
import type { OfferCase } from './asks.ts';
import type { Hue } from './meaning.ts';
import type { StepState } from './status.ts';
import type { WaitVerb } from '../../contracts/wait-action.contract.ts';
import type { FailedCheck } from '../../contracts/failed-check.contract.ts';
import type { PartWhy } from '../../contracts/join-says.contract.ts';

/** A wait on a person, as its words read it: the step that waits, none for a wait of the run's own, and how many steps are done. */
export type Wait = { step: string | null; done: number; failed?: FailedCheck | null };

/** The words of a wait: the card's tag, its one sentence, and its button, given the step whose work there is to read, if one. */
interface WaitWords {
  readonly tag: (wait: Wait) => string;
  readonly sentence: (wait: Wait) => string;
  readonly open: (wait: Wait, read: string | null) => string;
}

/**
 * A person's words for a state: the rail's short word (on the chip, the rail and the card's tag), what it means on hover, and, for a
 * state the api lists as waiting on a person, the words of that wait; null for a state that waits on nobody.
 */
export interface PersonWords {
  readonly rail: string;
  readonly meaning: string;
  readonly tag: WaitWords['tag'] | null;
  readonly sentence: WaitWords['sentence'] | null;
  readonly open: WaitWords['open'] | null;
}

/** What a node of a workflow says under its name when it is drawn alone at M: what the kind of node does. */
export const NODE_WORDS: Record<NodeKind, string> = {
  step: '',
  condition: 'routes',
  workflow: 'hands off',
  card: 'files a card',
  command: 'runs a command',
  wait: 'waits',
  join: 'joins runs',
};

/** What a workflow node that starts one run for each item says under its name. */
export const EACH_WORD = 'hands off, once each';

/** What a waiting card's button says where the card names nothing to read: it opens the run's page. */
export const OPENS = 'Open the run';

/**
 * What a waiting card's button says, by what it does (`WaitVerb`): its verb alone on its face, so that no step's name widens it, and the
 * verb with the step it is done to as its name to a screen reader, its hover and its modal's title.
 */
export const WAIT_ACTIONS = {
  approve: { face: 'Approve', named: (step: string) => `Approve ${step}` },
  answer: { face: 'Answer', named: (step: string) => `Answer ${step}` },
  fix: { face: 'Fix it', named: (step: string) => `Fix it ${step}` },
} as const satisfies Record<WaitVerb, { face: string; named: (step: string) => string }>;

/** The most characters of a failed check's cause a card's line keeps; the whole is on hover. */
export const CAUSE_MAX = 48;

/** The causes the board names itself, from codes: a memory kill, a check that did not finish, a check that says no more than it failed. */
export const CAUSE_WORDS = { memory: 'out of memory', unfinished: 'did not finish', failed: 'failed' } as const;

/**
 * The words around a blocker's own (`Blocked`): the tag of the fix the api recommends, what stands in place of a press the caller or the
 * board cannot make, what is said where a command was refused, the head of what an earlier try offered, and the fold of the other ways.
 */
export const FIXES = {
  recommended: 'Recommended',
  needs: (roles: readonly string[]) => `Needs the role ${roles.join(' or ')}`,
  noRole: 'No role you can see allows this',
  terminal: 'Run this in a terminal',
  refused: 'Refused',
  offered: 'Offered then',
  otherWay: 'Another way',
  dollars: 'In dollars',
  choose: 'Choose',
  sent: 'Sent',
  cancel: 'Back',
  link: 'Open the page',
} as const;

/** A count up to twelve in a word, capitalised; in digits past it. */
const COUNTED = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];

/** How many steps are done, as a sentence and its space; nothing for none. */
const doneSaid = (done: number) =>
  done === 0 ? '' : done === 1 ? 'One step is done. ' : `${COUNTED[done] ?? String(done)} steps are done. `;

/** A step's name as a sentence starts with it. */
const named = (step: string | null) => (step ? step.charAt(0).toUpperCase() + step.slice(1) : 'A step');

const opens = () => OPENS;

/** No wait: the words of a state that waits on nobody. */
const NONE = { tag: null, sentence: null, open: null } as const;

const APPROVE: WaitWords = {
  tag: (wait) => (wait.step ? `approve ${wait.step}` : 'approve'),
  sentence: (wait) => `${doneSaid(wait.done)}${named(wait.step)} waits for your approval.`,
  open: (_, read) => (read ? `Read the ${read}` : OPENS),
};

const BUDGET: WaitWords = {
  tag: () => 'past budget',
  sentence: (wait) => `${named(wait.step)} is past its budget.`,
  open: opens,
};

/** A state that waits on you: the rail says `waiting` of every gate alike, in the hue that is yours, and its wait says what is asked. */
const GATE = 'waiting';

/** A person's words for each state of a step. */
export const PERSON: Record<StepState, PersonWords> = {
  working: { rail: 'working', meaning: 'Its session is running.', ...NONE },
  paused: {
    rail: 'paused',
    meaning: 'Paused by the store; resumes as the same try.',
    ...NONE,
  },
  'asks-in-session': { rail: 'asking', meaning: 'Its session is asking a person a question.', ...NONE },
  checking: { rail: 'checking', meaning: 'It signed off, and the run is running its check.', ...NONE },
  verified: { rail: 'verified', meaning: 'Its check passed.', ...NONE },
  unverified: { rail: 'done', meaning: 'Signed off with no check.', ...NONE },
  blocked: {
    rail: GATE,
    meaning: 'Stopped; needs your word to go on.',
    tag: (wait) => (wait.step ? `answer ${wait.step}` : 'answer'),
    sentence: (wait) => `${named(wait.step)} stopped and needs your word to go on.`,
    open: () => 'Read the question',
  },
  'awaiting-approval': {
    rail: GATE,
    meaning: 'Waiting for your approval.',
    ...APPROVE,
  },
  exhausted: {
    rail: GATE,
    meaning: 'Out of rounds. Another round, or go on?',
    tag: () => 'out of rounds',
    sentence: (wait) => `${named(wait.step)} is out of rounds.`,
    open: opens,
  },
  'over-budget': {
    rail: GATE,
    meaning: 'Past its budget. Raise the cap to go on.',
    ...BUDGET,
  },
  'budget-exhausted': {
    rail: GATE,
    meaning: 'Stopped at its budget. Raise the cap to go on.',
    ...BUDGET,
  },
  unsigned: {
    rail: 'retry',
    meaning: 'No closeout the run accepts. Try it again.',
    tag: () => 'try it again',
    sentence: (wait) => `${named(wait.step)} ended without signing its work. Try it again.`,
    open: opens,
  },
  denied: {
    rail: 'retry',
    meaning: 'Refused a call. Try it again.',
    tag: () => 'tool refused',
    sentence: (wait) => `${named(wait.step)} was refused a tool it called. Try it again.`,
    open: opens,
  },
  failed: { rail: 'failed', meaning: 'Its session failed.', ...NONE },
  'failed-check': {
    rail: 'retry',
    meaning: 'Its check failed. Try again, or rerun the check.',
    tag: (wait) => (wait.failed ? `${wait.failed.check}: ${wait.failed.cause}` : 'check failed'),
    sentence: (wait) => `${named(wait.step)} failed its check.`,
    open: () => 'Read the check',
  },
  waiting: { rail: 'pending', meaning: 'It has not started yet.', ...NONE },
  'waiting-for-slot': {
    rail: 'queued',
    meaning: 'Queued until a run in flight ends.',
    ...NONE,
  },
  queued: {
    rail: 'queued',
    meaning: 'Filed, and waits for room on the machine to start.',
    ...NONE,
  },
  'answer-sent': {
    rail: 'sent',
    meaning: 'Your answer is sent. The run picks it up next.',
    ...NONE,
  },
  held: {
    rail: 'held',
    meaning: 'A person holds the run.',
    ...NONE,
  },
  cancelled: { rail: 'cancelled', meaning: 'The run was called off.', ...NONE },
  skipped: { rail: 'skipped', meaning: 'Its route was not taken.', ...NONE },
  sent: { rail: 'sent', meaning: 'Filed a card; another run carries on.', ...NONE },
  unreadable: {
    rail: 'unreadable',
    meaning: 'Its record holds an entry Nemia did not write.',
    ...NONE,
  },
  unknown: { rail: 'unknown', meaning: 'There is no record of its task.', ...NONE },
};

/** A step `waiting` whose check the store's pause holds: not to come, since it signed off, but held until the factories resume. */
export const PAUSED: Pick<PersonWords, 'rail' | 'meaning'> = {
  rail: 'paused',
  meaning: 'Signed off; its check runs once resumed.',
};

/** A step `waiting` on its run's setup: what must be ready before it starts is not, and it starts by itself once it is. */
export const SETTING_UP: Pick<PersonWords, 'rail' | 'meaning'> = {
  rail: 'setup',
  meaning: 'Setting up; starts by itself once ready.',
};

/**
 * A step not started on a run a person holds: named as any step to come, since it is drawn as one, and its meaning says the hold is why it
 * has not.
 */
export const HELD_TO_COME: Pick<PersonWords, 'rail' | 'meaning'> = {
  rail: PERSON.waiting.rail,
  meaning: 'Not started; the run is held.',
};

/** The one word of a run or a join that waits for the runs its split started, wherever a person reads it. */
export const JOINING = 'joining';

/** That word at the head of a list. */
export const JOINING_HEAD = 'Joining';

/** Why a part of a split needs a person, after its name (`partSays`, lib/joinSays.ts). */
export const PART_WORDS: Record<PartWhy, string> = {
  waits: 'needs you',
  failed: 'failed',
  cancelled: 'was called off',
  missing: 'is missing',
};

/** A join `waiting` on the runs its split started: neither to come nor at work itself. */
const JOINING_WORDS: Pick<PersonWords, 'rail' | 'meaning'> = {
  rail: JOINING,
  meaning: 'Waits for the runs it joins.',
};

/**
 * The rail word and meaning of a step by its state, by what it waits on where a state has a wait of its own (the pause's, the setup's, a
 * join's parts), and by whether a person holds the run (`runHeld`), which a step not started waits on. `runHeld` has no default, as
 * `stepState`'s has none.
 * @param state The step's state.
 * @param on What the step waits on, or null where it waits on nothing.
 * @param runHeld Whether a person holds the run.
 */
export const stateWordsOf = (state: StepState, on: WaitOn | null, runHeld: boolean) => {
  if (state === 'waiting' && on === 'pause') return PAUSED;
  if (state === 'waiting' && on === 'setup') return SETTING_UP;
  if (state === 'waiting' && on === 'parts') return JOINING_WORDS;
  if (runHeld && (state === 'waiting' || state === 'waiting-for-slot')) return HELD_TO_COME;
  return PERSON[state];
};

/**
 * What a chip says on hover: what its state means; for a step the store's pause parked, the api's sentence, which names the call it
 * stopped after or the call cut, where it says more than the rail word; then the step's note, when it has one.
 * @param state The step's state.
 * @param meaning What the state means, in words.
 * @param message The api's sentence of the step, or undefined where it says none.
 * @param note The step's note, or null where it has none.
 */
export const chipTitle = (state: StepState, meaning: string, message: string | undefined, note: string | null) =>
  [meaning, state === 'paused' && message && message !== PERSON.paused.rail ? message : null, note || null]
    .filter((line) => line !== null)
    .join('\n');

/**
 * A check's verdict as a person reads it, from its codes: `passed`, `exit 1` for the code it failed with (`failed` where it gave none),
 * `unfinished` for one that did not finish, `checking` while it runs, and `unknown` for a task the engine has no record of.
 */
export function verdictWords({ result, exit }: CheckVerdict) {
  if (result === 'failed') return exit === null ? 'failed' : `exit ${exit}`;
  return result === 'running' ? 'checking' : result;
}

/**
 * The words of the waits a run has of its own, which no step's state says: a hold only a person lifts, a run it waits on that never
 * succeeds without a person, and a check that did not finish, which refused nothing.
 */
export const RUN_WAITS: Record<'hold' | 'after' | 'part' | 'unfinished' | 'condition', WaitWords> = {
  hold: {
    tag: () => 'held',
    sentence: () => 'Held until a run succeeds. Lift or release it.',
    open: opens,
  },
  part: { tag: () => 'a part needs you', sentence: () => 'A part of it stopped and needs you.', open: opens },
  after: { tag: () => 'waits on a run', sentence: () => 'Waits on a run that needs you.', open: opens },
  unfinished: {
    tag: (wait) => (wait.failed ? `${wait.failed.check}: ${wait.failed.cause}` : 'check unfinished'),
    sentence: (wait) => `${named(wait.step)}'s check did not finish. Run it again.`,
    open: () => 'Read the check',
  },
  condition: {
    tag: () => 'waits on a condition',
    sentence: (wait) => `${named(wait.step)} has waited over an hour on a condition.`,
    open: opens,
  },
};

/**
 * The words a runs-page row says beside its chip of what its step waits on, where it waits on no person: the run it waits on (`waits
 * on` before its id), the checkout (`waits on` the id of the run that has it and `· the checkout`, or the checkout alone where no run
 * is named), a run slot, a hold until a run succeeds (`until` and `succeeds` around its id, and after it why it never succeeds where it
 * will not:
 * called off, not in the store, failed), a step past its cap; a held row's hold line (`noWhy` where its person said no why, `by`
 * before who they said they are); how many more runs a wait names after the one it says (`+2`); and on hover, its round of its
 * rounds, its budget's ring and how many runs wait on it.
 */
export const NOW_WORDS = {
  waitsOn: 'waits on',
  slot: 'a run slot',
  until: '· until',
  succeeds: 'succeeds',
  calledOff: '(cancelled)',
  missing: '(not in the store)',
  failed: '(failed)',
  noWhy: 'no reason given',
  by: 'by',
  over: (cap: string) => `over its ${cap}`,
  ring: (spent: string, cap: string) => `its step: ${spent} of its ${cap} cap`,
  more: (count: number) => `+${count}`,
  waitedBy: (count: number) => (count === 1 ? 'a run waits on it' : `${count} runs wait on it`),
  inHand: (who: string) => `· ${who} has it`,
  hasIt: (who: string) => `${who} has it in hand`,
  backAt: (at: string) => `back to you at ${at}`,
  notTimed: 'not timed while nothing is asked',
  someone: 'someone',
} as const;

/**
 * Where a run stands, in a word, as the start form, the run's header and its tag name it (`standingOf`): waiting on a
 * person, joining the runs it started, running, or finished; a cancelled run says `ENDED.cancelled.word`.
 */
export const STANDING = { waiting: 'waiting', joining: JOINING, running: 'running', finished: 'finished' } as const;

/** The tag over an ask of hers in the chat, while it is asked: a permission's `Asks to run` is an action, and says so. */
export const ASKING = 'asking';

/** The words of a wait the board has no kind for. */
export const ANY_WAIT: WaitWords = { tag: () => GATE, sentence: () => 'It waits on you.', open: opens };

/** How a finished run ended, as every page says it: a word, its whole sentence, and the hue it is drawn in. */
type Ended = { word: string; title: string; hue: Hue };

/** How a finished run of each outcome ended (`Ended`): the one table of an outcome's word and hue. */
export const ENDED: Record<RunOutcome, Ended> = {
  succeeded: { word: 'done', title: 'Every step of it is done.', hue: 'sage' },
  cancelled: { word: 'cancelled', title: 'Somebody called it off.', hue: 'grey' },
  failed: { word: 'failed', title: 'It stopped on a step that failed.', hue: 'failure' },
  undecided: { word: 'undecided', title: 'Nobody has decided its result.', hue: 'yours' },
  pruned: {
    word: 'torn-down',
    title: 'Torn down before it ended.',
    hue: 'grey',
  },
};

/** What a row of what a run owes says: its word, the hue it is drawn in, and whether the api's sentence stands under it. */
type Owed = { readonly word: string; readonly hue: Hue; readonly says: boolean };

/** Why an ended run's worktree still stands (`worktreeSaid`), as its row says it; `goesAt` says the first with its moment. */
export const WORKTREE_OWED = {
  NotDue: { word: 'Goes later', hue: 'grey', says: false },
  NotSettled: { word: 'Settling', hue: 'grey', says: true },
  Held: { word: 'Held', hue: 'grey', says: true },
  KeepWorktrees: { word: 'Kept', hue: 'grey', says: true },
  Locked: { word: 'Locked', hue: 'grey', says: true },
  InUse: { word: 'In use', hue: 'grey', says: true },
  Unread: { word: 'Unreadable', hue: 'grey', says: true },
  Unsaved: { word: 'Unsaved work', hue: 'grey', says: true },
  RemoveFailed: { word: 'Not removed', hue: 'failure', says: true },
} as const satisfies Record<WorktreeSaid, Owed>;

/**
 * When an ended run's worktree goes, as its row says it.
 * @param at The moment, in words.
 */
export const goesAt = (at: string) => `Goes ${at}`;

/**
 * How a duty the run owes stands (`dutySaid`), as its row says it. A late one says none of the api's sentence, since Skip stands for the
 * command it names: where it failed, its row says the words of that answer alone (`owesOf`).
 */
export const DUTY_OWED = {
  asked: { word: 'Asked', hue: 'grey', says: false },
  late: { word: 'Late', hue: 'failure', says: false },
  failed: { word: 'Failed', hue: 'failure', says: true },
  unheld: { word: 'No program', hue: 'grey', says: false },
} as const satisfies Record<DutySaid['how'], Owed>;

/** The hue each phase of a program is drawn in: Running as alive, Down as failure, the others at rest. */
export const PROGRAM_HUE: Record<NonNullable<Program['status']>['phase'], Hue> = {
  Pending: 'grey',
  Waiting: 'grey',
  Running: 'alive',
  Down: 'failure',
};

/**
 * A person's word for each state of an inbox card (`CardState`), its whole sentence on hover, and the hue its chip is drawn in: the card's
 * own three until it starts, and its run's phase from then on, said as the runs pages say it — `waiting` for a run waiting on a
 * person, and `cancelled` for one called off (`ENDED`).
 */
export const CARD_WORDS: Record<CardState, { word: string; title: string; hue: Hue }> = {
  filed: { word: 'filed', title: 'Not started. Start or queue it.', hue: 'grey' },
  queued: { word: 'queued', title: 'Starts when a run slot is free.', hue: 'grey' },
  refused: { word: 'refused', title: 'Start refused. Edit the card or unqueue it.', hue: 'failure' },
  pending: { word: 'pending', title: 'Its run waits its turn.', hue: 'grey' },
  running: { word: 'working', title: 'Its run is at work.', hue: 'alive' },
  waiting: { word: 'waiting', title: 'Its run waits on you.', hue: 'yours' },
  succeeded: { word: ENDED.succeeded.word, title: `Its run is done. ${ENDED.succeeded.title}`, hue: ENDED.succeeded.hue },
  failed: { word: ENDED.failed.word, title: `Its run failed. ${ENDED.failed.title}`, hue: ENDED.failed.hue },
  stopped: { word: 'stopped', title: 'Its run was stopped before it ended.', hue: 'grey' },
  cancelled: { word: ENDED.cancelled.word, title: `Its run was called off. ${ENDED.cancelled.title}`, hue: ENDED.cancelled.hue },
};

/** A person's word for a proposal's phase, its sentence on hover, and the hue its tag is drawn in. */
export type ProposalWords = { word: string; title: string; hue: Hue };

/**
 * A person's word for each phase of a factory's proposal (`ProposalPhase`), its whole sentence on hover, and the hue its tag is drawn in:
 * `yours` while it waits on them, `failure` where it failed to apply, sage once applied, grey for the rest.
 */
export const PROPOSAL_WORDS: Record<ProposalPhase, ProposalWords> = {
  waiting: { word: 'waiting', title: 'It waits on your approval: Approve it, or Decline it.', hue: 'yours' },
  approved: {
    word: 'approved',
    title: 'Applies when its run succeeds. Decline to undo.',
    hue: 'grey',
  },
  applying: {
    word: 'applying',
    title: 'Being applied; it can no longer be declined.',
    hue: 'grey',
  },
  applied: { word: 'applied', title: 'Approved and applied: the factory reads it as written.', hue: 'sage' },
  declined: { word: 'declined', title: 'Declined: nothing of it was written.', hue: 'grey' },
  stale: { word: 'stale', title: 'Its object moved. Propose it again.', hue: 'grey' },
  dropped: { word: 'dropped', title: 'Its run failed; nothing was written.', hue: 'grey' },
  failed: { word: 'failed', title: 'Approved, and it failed to apply: its message says why.', hue: 'failure' },
};

/** A sentence a try is given in its box, the same for each case that asks for one: something to tell it, if anything. */
const TELL_IT = 'Optional. Told to the next try.';

/** What a try's box is called, for a case that may tell it something. */
const toTell = (step: string) => `What to tell ${step}, if anything`;

/**
 * A person's words for each offer of a run's page, by why its step waits (`OfferCase`): what its row says after the step's name — null
 * where it says the step's own words instead (its question, the api's word for a raise) — and the names of its form and its box, the box's
 * hint and the button. A case's words that only its row reads sit beside them: a try's words for why it ended unsigned, unfinished or
 * refused, the recheck's, the note beside answers chosen, a raise's buttons, and what a row says once its command is taken.
 */
export const OFFERS = {
  answer: {
    said: 'signed off blocked, and said nothing of what it needs',
    form: (step: string) => `Answer ${step}`,
    field: (step: string) => `Your answer to ${step}`,
    placeholder: 'Told to the next try.',
    note: 'Note (optional)',
    button: 'Answer and continue',
  },
  'try-again': {
    said: {
      unsigned: 'gave no closeout the run accepts',
      unfinished: 'has a check that did not finish',
      refused: 'was refused by its check',
    },
    form: (step: string) => `Try ${step} again`,
    field: toTell,
    placeholder: TELL_IT,
    button: 'Try again',
    recheck: {
      placeholder: 'A recheck tells nobody.',
      note: 'Not sent. Pick a session to send it.',
    },
  },
  denied: {
    said: (calls: string | null) => `was denied a call${calls ? ` (${calls})` : ''}; a new run can allow it`,
    unjudged: (calls: string | null) => `was refused a call${calls ? ` (${calls})` : ''}; a new try may pass`,
    form: (step: string) => `Try ${step} again`,
    field: toTell,
    placeholder: TELL_IT,
    button: 'Try again',
  },
  raise: {
    said: null,
    form: (step: string) => `Raise ${step}'s budget`,
    field: toTell,
    placeholder: TELL_IT,
    button: 'Raise budget',
    buttons: { round: 'Raise budget', recheck: 'Recheck', answer: 'Raise and answer' },
  },
  'send-back': {
    said: 'failed',
    form: (step: string) => `Send back the work of ${step}`,
    field: () => 'What to fix (optional)',
    placeholder: 'What to fix. Empty: what is said above.',
    button: 'Send back',
    again: 'Check again',
    asked: 'sent back; the next tick files it',
  },
  continue: {
    said: 'is asked to stop; its next try follows',
    form: (step: string) => `Continue ${step}`,
    field: toTell,
    placeholder: TELL_IT,
    button: 'Continue',
  },
  enough: {
    said: 'is out of rounds; approve it as it stands',
    form: (step: string) => `Approve ${step} as it stands`,
    field: (step: string) => `Why ${step} is good enough`,
    placeholder: 'Required. Handed to every step after the loop.',
    button: 'Approve as it stands',
    approved: (step: string) => `of ${step} approved as it stands`,
  },
} as const satisfies Record<OfferCase, OfferWords & Readonly<Record<string, unknown>>>;

/**
 * The words of a series of questions (`Questions`): that a question takes several answers, which option its asker picks and which was
 * chosen, who answered, and the two ways out the board supplies on every question, as the Agent SDK's question tool supplies "Other"
 * itself: no agent writes them.
 */
export const SERIES = {
  takesAny: 'Choose any',
  pick: 'Its pick',
  chosen: 'chosen',
  answered: 'Answered',
  approved: 'Approved',
  withNote: (note: string) => `, with the note “${note}”`,
  addWords: 'Add your words',
  words: (title: string) => `Your own words on ${title}`,
  ways: { else: 'Something else', none: 'None of these' },
  wayWords: { else: 'Say it in your words', none: 'Why none fits (optional)' },
  beside: 'Your words (optional)',
} as const;

/** What opens the whole of something cut: its face, and its name to a screen reader. */
export const READ_ALL = { face: 'All of it', named: (title: string) => `All of it, ${title}` } as const;

/**
 * How a try was reached, by the cause that replaced the one before it (`tryLabel`): the store's own word where it reads as one, and words
 * for a check judged again because the condition it waits on was written again.
 */
export const TRY_WORDS: Readonly<Record<TryCause, string>> = {
  retries: 'retries',
  signoff: 'signoff',
  continue: 'continue',
  fresh: 'fresh',
  recheck: 'recheck',
  round: 'round',
  merge: 'merge',
  condition: 'condition changed',
  back: 'back',
};

/** Why nobody judged a call its harness refused, as a step's facts say it beside the call. */
export const UNCHECKED_WORDS: Readonly<Record<UncheckedReason, string>> = {
  NoCheckInSession: 'no check in this session',
  NoVerdict: 'the check gave no answer',
  NobodyToAsk: 'nobody to ask',
  Unknown: 'unknown',
};

/** What every offer's words hold (`OFFERS`). */
interface OfferWords {
  readonly said: string | null | Readonly<Record<string, string>> | ((calls: string | null) => string);
  readonly form: (step: string) => string;
  readonly field: (step: string) => string;
  readonly placeholder: string;
  readonly button: string;
}

/**
 * One skill a session loaded as a person reads it: its name, where it was held (`origin not known` where no place of the run holds it)
 * and `read by path` where the session opened its SKILL.md instead of loading it by the Skill tool.
 * @param s The loaded skill, as the run's step serves it.
 */
export const loadedSkillWord = (s: { skill: string; by: 'tool' | 'path'; origin: string | null }) =>
  `${s.skill} · ${s.origin ?? 'origin not known'}${s.by === 'path' ? ' · read by path' : ''}`;

/** Each access mode of a factory in the board's word. */
export const ACCESS_WORDS: Readonly<Record<AccessMode, string>> = { refuse: 'Enforce', record: 'Watch' };

/** Each label a catalog is given, as the form that adds one says it: its name, and what giving it means. */
export const CATALOG_TRUST_TILES: Readonly<Record<CatalogTrust, { title: string; line: string }>> = {
  official: { title: 'Official', line: "The vendor's own catalog." },
  trusted: { title: 'Trusted', line: 'You read it and rely on it.' },
  unreviewed: { title: 'Unreviewed', line: 'Nobody has looked at it. What it runs is filed by you alone.' },
};
