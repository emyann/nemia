/** What a gate asks, as the api serves it, for the stories of the parts that ask it: changes, things to do and waits, files and budgets. */
import type { StepAsk } from 'objects';
import type { OwedFile, OwedFiles } from '../src/facts/gateOwed.ts';
import { PAGE_BEFORE, PAGE_GROWN, PAGE_PICTURE, PHONE_PICTURE } from './grounds.ts';
import type { ViewContext } from '../src/facts/viewContext.ts';
import shaped from './shaped.json' with { type: 'json' };

/** A card the node behind the gate files. */
const card = (name: string, title: string) => ({
  node: 'file-cards',
  kind: 'Card' as const,
  action: 'create' as const,
  name,
  title,
  declined: false,
  accepted: false,
  widenedBy: null,
  message: null,
  objects: [],
});

/** Two cards to file. */
export const CARDS = [
  card('read-the-old-records', 'store: Read the old records before they are cut'),
  card('say-what-is-kept', 'docs: Say what a finished run keeps'),
];

/** A definition change that widens access: it starts unanswered. */
export const WIDENING = {
  node: 'apply-changes',
  kind: 'Proposal' as const,
  action: 'create' as const,
  name: 'let-the-agent-diff',
  title: 'Let the implementer run git diff',
  declined: false,
  accepted: false,
  widenedBy: ['allow Bash(git diff *)'],
  message: null,
  objects: [{ kind: 'Agent' as const, name: 'implementer', verb: 'update' as const, access: null, fields: null }],
};

/** An ask as the api serves it: a thing to do, open, unless `over` says otherwise. */
const askOf = (name: string, words: string, why: string, over: Partial<StepAsk> = {}) =>
  ({
    name,
    field: 'asks',
    kind: 'do',
    words,
    why,
    state: 'open',
    metAt: null,
    metBy: null,
    on: null,
    before: [],
    holds: false,
    command: null,
    ...over,
  }) satisfies StepAsk;

/** What a wait is on: a run at work, unless `over` says otherwise. */
const waitedOn = (name: string, over: Partial<NonNullable<StepAsk['on']>> = {}) =>
  ({
    kind: 'Run',
    name,
    run: name,
    title: null,
    status: 'running',
    step: null,
    costUsd: null,
    needsYou: false,
    never: false,
    message: 'it has not succeeded yet',
    ...over,
  }) satisfies StepAsk['on'];

/** A person, as the api names who met an ask. */
const KIM = { kind: 'user', user: 'kim' } as const;

/** What a step can ask around its gate, one of each way it stands. */
export const ASKS = {
  open: askOf('place', 'quick-7c2f succeeds', 'It builds on the git folder that run adds.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia release quick-7c2f',
    on: waitedOn('quick-7c2f', { title: 'place: A walled session can commit in its git worktree', step: 'implement', costUsd: 3.11 }),
  }),
  yours: askOf('names', 'the work of card rename-the-pictures succeeds', 'Both change the same names.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia release quick-3e8b',
    on: waitedOn('rename-the-pictures', {
      kind: 'Card',
      run: 'quick-3e8b',
      title: 'board: Rename every picture',
      status: 'awaiting approval',
      step: 'review',
      costUsd: 6.4,
      needsYou: true,
    }),
  }),
  notStarted: askOf('docs', 'the work of card say-what-is-kept succeeds', 'It links the page that card writes.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia start say-what-is-kept',
    on: waitedOn('say-what-is-kept', {
      kind: 'Card',
      run: null,
      title: 'docs: Say what a finished run keeps',
      status: null,
      message: 'no run was started from it yet',
    }),
  }),
  met: askOf('fences', 'quick-9a1d succeeds', 'Review is read-only once it lands.', {
    kind: 'wait',
    before: ['implement'],
    state: 'met',
    metAt: '2026-10-12T15:02:00.000Z',
    on: waitedOn('quick-9a1d', { title: 'agents: Review is read-only', status: 'succeeded', message: 'it succeeded' }),
  }),
  never: askOf('keys', 'quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7 succeeds', 'It reads the keys that run moves.', {
    kind: 'wait',
    before: ['implement'],
    command: 'nemia retry quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7 implement',
    on: waitedOn('quick-the-long-named-run-that-moves-every-key-of-the-store-1sw7', {
      title: 'store: Move every key of the store',
      status: 'failed',
      needsYou: true,
      never: true,
      message: 'it failed, so it is not met without you',
    }),
  }),
  toDo: askOf('protect', 'Require the review on the main branch', 'Only an owner of the repository can set it.', {
    command: 'nemia condition r-1 design protect --status True',
  }),
  done: askOf('token', 'Renew the token the pictures are read with', 'It ends this week.', {
    state: 'met',
    metAt: '2026-10-12T16:40:00.000Z',
    metBy: KIM,
  }),
} satisfies Record<string, StepAsk>;

/** A text a gate asks about, as the api serves it. */
export const OWED_TEXT = 'accent: ink\ncorner: cut\ngrain: quiet\n';

/** A file a gate asks a yes for, a modified picture unless `over` says otherwise, its content named by `over` or its path. */
export const owedFile = (path: string, over: Partial<OwedFile> = {}) =>
  ({
    path,
    change: 'modified',
    content: `at-${path}`,
    kind: 'image',
    before: PAGE_BEFORE,
    after: PAGE_PICTURE,
    accepted: false,
    ...over,
  }) satisfies OwedFile;

/** Where the api serves a file of the gate that is no picture of these stories. */
export const owedAt = (path: string) => `/api/runs/r-1/steps/design/gate/files/${encodeURIComponent(path)}?at=b2c3`;

/** The files of a gate, read. */
export const owed = (...items: OwedFile[]) => ({ base: 'a1b2', head: 'b2c3', items, message: null }) satisfies OwedFiles;

/** One of each way a file is changed and shown: three modified pictures, an added one, a removed one, a text and one with no preview. */
export const OWED = {
  home: owedFile('board/home.png', { says: 'Home, its first row sent with no yellow edge, the others still asking.' }),
  runs: owedFile('board/runs.png', { after: PAGE_GROWN, says: 'The runs, each with the step it is on.' }),
  phone: owedFile('board/phone.png', { before: PHONE_PICTURE, after: PHONE_PICTURE }),
  added: owedFile('board/inbox.png', { change: 'added', before: null, says: 'The inbox with nothing in it.' }),
  removed: owedFile('board/old-home.png', { change: 'removed', content: null, after: null }),
  text: owedFile('theme/ink.yaml', { kind: 'text', before: owedAt('theme/ink.yaml'), after: owedAt('theme/ink.yaml') }),
  font: owedFile('theme/a-face-whose-name-is-as-long-as-a-file-can-reasonably-have.woff2', {
    says: 'The face the numbers are set in, cut to what is drawn.',
    kind: 'other',
    before: owedAt('theme/face.woff2'),
    after: owedAt('theme/face.woff2'),
  }),
};

/**
 * The budgets a step proposes for the two after it, or, approved, the caps its approval set, the first step at work since; `past` puts them
 * past the factory's line.
 */
export const budgetsOf = (from: 'proposed' | 'approved', past = false) =>
  ({
    from,
    steps: [
      {
        step: 'review',
        usd: 60,
        said: '$60.00',
        why: 'Five parts, as the two wide runs took.',
        workflow: 40,
        above: true,
        measured: { runs: 9, median: 21.4, p90: 48 },
        spent: from === 'approved' ? 31.2 : 0,
      },
      { step: 'land', usd: 8, said: '$8.00', why: null, workflow: 16, above: false, measured: null, spent: 0 },
    ],
    said: `spent ${from === 'approved' ? '$34.30' : '$3.10'} so far; at most $71.10 under these caps`,
    spent: from === 'approved' ? { usd: 34.3, said: '$34.30' } : { usd: 3.1, said: '$3.10' },
    rest: { usd: 0, uncapped: ['publish'] },
    ...(past ? { line: { usd: 50, said: 'at most $71.10 passes the line of $50 the factory set for a run of build' } } : {}),
  }) satisfies NonNullable<ViewContext['data']['budgets']>;

type ViewChanges = NonNullable<ViewContext['data']['changes']>;

/** Every kind of change: one filed, one patched, one that can no longer be deleted, a definition changed with its diff, one widening. */
export const EVERY_CHANGE = [
  CARDS[0],
  { ...CARDS[1], action: 'patch' as const, name: 'move-the-reads', title: 'Move the reads' },
  {
    ...CARDS[1],
    action: 'delete' as const,
    name: 'an-old-card',
    title: 'Clear the old records by hand',
    message: 'the card is started: its run is at work',
  },
  ...(shaped.changes as unknown as ViewChanges),
  WIDENING,
  {
    ...WIDENING,
    name: 'drop-the-charts',
    title: 'Remove the skill charts',
    widenedBy: [],
    warnings: ['agent planner still names charts, and is given the skill of that name found elsewhere.'],
    objects: [{ kind: 'Skill', name: 'charts', verb: 'delete', access: 'narrows', fields: [] }],
  },
] as unknown as ViewChanges;

/** The command that declines a file a gate only shows, as the api serves it (`gate.files.declineWith`). */
export const DECLINE_WITH = 'nemia approve r-1 implement --decline-file "<path>=<what is wrong>"';
