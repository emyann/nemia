/**
 * What the run's runners read and print, pure, off the api's answers: a person's `--answer`s numbered and lettered as `nemia decide`
 * prints them into the `answers` the api takes, `--budget <step>=<amount>` and `--model <step>=<model>` read, a plan card's frontmatter
 * read off a file, an `--input` sent as text or bytes; and the lines each verb prints of what the api answered. A refusal asserts its
 * class and exit code, never its words.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { Refused } from '../src/refused.ts';
import { cancelLines, conditionLines, dutyLines, holdLines, refreshLines, routeLines, waitLines } from '../src/commands/runs/act.ts';
import { approveLines, budgetsOf, changesNamed, retryLines, sayLines } from '../src/commands/runs/answer.ts';
import { numberedAnswers } from '../src/commands/runs/answers.ts';
import { nowLines, pauseLines, timeoutLines } from '../src/commands/runs/pause.ts';
import { inputsOf, modelsOf, planCardOf } from '../src/commands/runs/start.ts';
import { startedLines } from '../src/commands/runs/started.ts';
import { forgottenLine } from '../src/commands/runs/forgotten.ts';
import { heldLines } from '../src/objects/deleted-factory.ts';
import { decidedWords, FILE_LIMIT, type FactoryDeletion, type RunRemoved, type RunStarted } from 'objects';

/** `act` refused, exit 2. */
const refused = (act: () => unknown) =>
  assert.throws(act, (err: unknown) => {
    assert.ok(err instanceof Refused, String(err));
    assert.equal(err.code, 2);
    return true;
  });

const QUESTIONS = [
  {
    title: 'Which store?',
    body: '',
    options: [
      { label: 'redis', meaning: '' },
      { label: 'memory', meaning: '' },
    ],
    recommended: 'redis',
    multiple: false,
  },
  {
    title: 'Which tests?',
    body: '',
    options: [
      { label: 'unit', meaning: '' },
      { label: 'e2e', meaning: '' },
      { label: 'none', meaning: '' },
    ],
    recommended: 'unit',
    multiple: true,
  },
];

test('--answer n=letter resolves to the question and label, several letters and own words too, numbered from 1 across the step', () => {
  assert.deepEqual(numberedAnswers(QUESTIONS, ['1=b', '2=a,b: and a smoke test'], 'r-1'), [
    { question: 'Which store?', chose: ['memory'] },
    { question: 'Which tests?', chose: ['unit', 'e2e'], own: 'and a smoke test' },
  ]);
  assert.deepEqual(numberedAnswers(QUESTIONS, ['1: neither, a file'], 'r-1'), [
    { question: 'Which store?', chose: [], own: 'neither, a file' },
  ]);
  assert.deepEqual(numberedAnswers(QUESTIONS, ['1=none', '2=None: none of them yet'], 'r-1'), [
    { question: 'Which store?', chose: [], none: true },
    { question: 'Which tests?', chose: [], none: true, own: 'none of them yet' },
  ]);
  assert.deepEqual(numberedAnswers([], ['1=a'], 'r-1'), [], 'a step that asks none is the api to refuse');
});

test('REFUSED, exit 2: an --answer in no form (none beside a letter among them), a question past the last, a letter the question does not offer', () => {
  refused(() => numberedAnswers(QUESTIONS, ['a=1'], 'r-1'));
  refused(() => numberedAnswers(QUESTIONS, ['3=a'], 'r-1'));
  refused(() => numberedAnswers(QUESTIONS, ['1=c'], 'r-1'));
  refused(() => numberedAnswers(QUESTIONS, ['2=a,none'], 'r-1'));
});

test('--budget step=amount reads into budgets; one that is not a step and dollars above zero is refused, exit 2', () => {
  assert.deepEqual(budgetsOf(['implement=60', 'review=2.5'], 'r-1', 'ship'), [
    { step: 'implement', usd: 60 },
    { step: 'review', usd: 2.5 },
  ]);
  for (const bad of ['60', 'implement=', '=60', 'implement=0', 'implement=$5']) refused(() => budgetsOf([bad], 'r-1', 'ship'));
});

test('--decline node/name reads into declined; a value that is not a node and a change is refused, exit 2', () => {
  assert.deepEqual(changesNamed('decline', ['file-cards/foo', 'file-cards/b-c'], 'r-1', 'next'), [
    { node: 'file-cards', name: 'foo' },
    { node: 'file-cards', name: 'b-c' },
  ]);
  for (const bad of ['foo', '/foo', 'file-cards/', ' / ']) refused(() => changesNamed('decline', [bad], 'r-1', 'next'));
});

test('--accept node/name reads into accepted, as --decline does into declined', () => {
  assert.deepEqual(changesNamed('accept', ['apply-changes/fence'], 'r-1', 'review'), [{ node: 'apply-changes', name: 'fence' }]);
  refused(() => changesNamed('accept', ['fence'], 'r-1', 'review'));
});

test('nemia approve prints each change declined, after the line of the try', () => {
  const lines = approveLines(
    { step: 'next', try: 1, at: 't', message: null, file: 'f', next: 'step' as const, declined: [{ node: 'file-cards', name: 'foo' }] },
    'r-1',
    false,
  );
  assert.ok(lines.some((l) => /declined\s+file-cards\/foo/.test(l)));
});

test('nemia approve says how many files go on not accepted, and nothing where there is none', () => {
  const approved = { step: 'next', try: 1, at: 't', message: null, file: 'f', next: 'step' as const };
  const said = (notAccepted?: number) =>
    approveLines({ ...approved, ...(notAccepted === undefined ? {} : { notAccepted }) }, 'r-1', false).filter((l) =>
      /not accepted/.test(l),
    );
  assert.match(said(3).join(), /\b3 files\b/);
  assert.deepEqual([said(0), said()], [[], []]);
});

test('--model step=model reads into models; one that is not a step and a model is refused, exit 2', () => {
  assert.deepEqual(modelsOf(['implement=opus', 'review=sonnet']), { implement: 'opus', review: 'sonnet' });
  assert.equal(modelsOf([]), undefined);
  refused(() => modelsOf(['opus']));
});

test("a plan card's file gives its body, workflow: and after:; a file with no block of keys is the whole brief", () => {
  assert.deepEqual(planCardOf('c.md', '---\nworkflow: dev\n---\nDo it.\n', []), { body: 'Do it.', workflow: 'dev', after: [] });
  assert.deepEqual(planCardOf('c.md', '---\nworkflow: dev\nafter: a, b\n---\nDo it.\n', ['r-1', 'r-2']), {
    body: 'Do it.',
    workflow: 'dev',
    after: ['a', 'b'],
  });
  assert.equal(planCardOf('c.md', 'Do it.\n', []), null);
  assert.equal(planCardOf('c.md', '---\nA sentence: not a key\n---\nDo it.\n', []), null);
});

test("REFUSED, exit 2: a key a plan's card lacks; an after: with no --after", () => {
  refused(() => planCardOf('c.md', '---\nworkflow: dev\nrepo: /x\n---\nDo it.\n', []));
  refused(() => planCardOf('c.md', '---\nafter: a\n---\nDo it.\n', []));
});

test('an --input is read by its name and its size; a file not there, or a folder, is refused', () => {
  const dir = scratch('nemia-runs-inputs-');
  fs.writeFileSync(path.join(dir, 'notes.md'), 'hello\n');
  fs.writeFileSync(path.join(dir, 'shot.png'), Buffer.from([0x89, 0x50, 0xff, 0x00]));
  assert.deepEqual(inputsOf([path.join(dir, 'notes.md'), path.join(dir, 'shot.png')]), [
    { file: path.join(dir, 'notes.md'), name: 'notes.md', size: 6 },
    { file: path.join(dir, 'shot.png'), name: 'shot.png', size: 4 },
  ]);
  refused(() => inputsOf([path.join(dir, 'gone.md')]));
  refused(() => inputsOf([dir]));
});

test('REFUSED, exit 2, before anything is sent: a file past the cap', () => {
  const dir = scratch('nemia-runs-inputs-');
  const cap = Number(FILE_LIMIT);
  const huge = path.join(dir, 'huge.png');
  const also = path.join(dir, 'also.png');
  const small = path.join(dir, 'small.png');
  for (const [file, size] of [
    [huge, cap + 1],
    [also, cap + 2],
    [small, 10],
  ] as const) {
    fs.writeFileSync(file, '');
    fs.truncateSync(file, size);
  }
  assert.equal(inputsOf([path.join(dir, 'small.png')]).length, 1);
  fs.truncateSync(small, cap);
  assert.equal(inputsOf([small])[0]?.size, cap, 'a file at the cap is taken');
  fs.truncateSync(small, 10);
  refused(() => inputsOf([huge, also, small]));
});

test('nemia retry prints the try asked for, how, with what, and when it is filed; of a round, the round and its cap', () => {
  const typed = { runId: 'r-1', step: 'implement', round: false, mode: 'fresh', answered: false };
  assert.deepEqual(retryLines({ try: 3, file: '/a/retry-implement-3' }, typed), [
    'r-1  asked: try 3 of implement (--fresh) — the next tick files it, once',
    '   /a/retry-implement-3',
  ]);
  const [line] = retryLines({ try: 3, file: 'f', stopFirst: true }, { ...typed, model: 'opus', budget: 5, answered: true });
  assert.match(line ?? '', /\(--model opus, --budget 5\), with your answers — its harness blocked its session/);
  const [round] = retryLines({ step: 'review', round: 4, budget: 30, file: 'f' }, { ...typed, round: true });
  assert.match(round ?? '', /round 4 of review's loop, its cap raised to \$30/);
});

test('nemia approve prints the try approved and what the next tick files, each cap, the file; a loop accepted as it stands', () => {
  const approved = {
    step: 'ship',
    try: 1,
    at: 't',
    message: 'go',
    file: 'f',
    next: 'step' as const,
    caps: [{ step: 'implement', usd: 60, above: true, workflow: 40 }],
  };
  assert.deepEqual(approveLines(approved, 'r-1', false), [
    'r-1  approved: try 1 of ship, with your words — the next tick files ship',
    "   cap  implement $60.00 (above the workflow's $40.00)",
    '   whose decision: not said',
    '   f',
  ]);
  assert.match(approveLines({ ...approved, loop: true, next: 'nothing' }, 'r-1', false)[0] ?? '', /accepted: try 1 of ship as it stands/);
});

test('nemia approve and a retry with words say whose decision the answer was; a retry with none says nothing of it', () => {
  const approved = { step: 'plan', try: 1, at: 't', message: null, file: 'f', loop: false, caps: [], next: 'nothing' as const };
  const typed = { runId: 'r-1', step: 'plan', round: false, mode: 'continue', answered: false };
  const decided = { how: 'relayed', of: 'ann' } as const;
  const saying = (lines: readonly string[]) => lines.filter((line) => line.includes(decidedWords(decided))).length;
  for (const shape of [{}, { loop: true }, { sentBack: { step: 'plan', try: 2 } }])
    assert.equal(saying(approveLines({ ...approved, ...shape, decided }, 'r-1', false)), 1, JSON.stringify(shape));
  assert.equal(saying(retryLines({ try: 2, file: 'f', decided }, { ...typed, message: 'Smaller.' })), 1);
  assert.equal(retryLines({ try: 2, file: 'f' }, typed).length, 2);
});

test('nemia approve names what the hold it put waits for and the command that lifts it, and none where it put none', () => {
  const approved = { step: 'plan', try: 1, at: 't', message: null, file: 'f', loop: false, caps: [], next: 'waiting' as const };
  const lines = approveLines({ ...approved, hold: { runs: ['r-2'], cards: ['fix-k2q9'] } }, 'r-1', false).join('\n');
  for (const named of ['r-2', 'fix-k2q9', 'nemia hold r-1 --off']) assert.ok(lines.includes(named), named);
  assert.ok(!approveLines(approved, 'r-1', false).join('\n').includes('nemia hold'));
});

test('nemia approve and nemia retry name each question the act left unanswered, and print no such line where none was', () => {
  const unanswered = ['How?', 'Where?'];
  const approved = { step: 'plan', try: 1, at: 't', message: 'no', file: 'f', loop: false, caps: [], next: 'nothing' as const };
  const typed = { runId: 'r-1', step: 'plan', round: false, mode: 'continue', answered: false };
  const naming = (lines: readonly string[]) => lines.filter((line) => unanswered.every((title) => line.includes(title))).length;
  const sentBack = { step: 'plan', try: 2 };
  for (const [left, count] of [
    [{ unanswered }, 1],
    [{}, 0],
  ] as const) {
    assert.equal(naming(approveLines({ ...approved, sentBack, ...left }, 'r-1', false)), count, 'work sent back');
    assert.equal(naming(approveLines({ ...approved, loop: true, ...left }, 'r-1', false)), count, 'a loop ended');
    assert.equal(naming(retryLines({ try: 2, file: 'f', ...left }, typed)), count, 'another try');
  }
});

/** What `nemia condition` is answered with, no state and nothing it is about. */
const WRITTEN = {
  condition: { name: 'secret', try: 1, status: 'Unknown', reason: null, subject: null, link: null, message: '', at: 't', by: null },
};

test('nemia condition prints a thing to do with the command that turns it back: opened again once done, done once open', () => {
  const written = (status: 'True' | 'Unknown') => ({
    condition: { ...WRITTEN.condition, status },
  });
  const turns = (status: 'True' | 'Unknown') =>
    conditionLines(written(status) as unknown as Parameters<typeof conditionLines>[0], 'r-1', 'plan', true)[0]?.match(
      /--status (\w+)/,
    )?.[1];
  assert.deepEqual([turns('True'), turns('Unknown')], ['Unknown', 'True']);
});

test('nemia condition prints the state a condition was written with, its subject and its link, and nothing of one that has none', () => {
  const lines = (about: { reason: string | null; subject: string | null; link: string | null }) =>
    conditionLines(
      { ...WRITTEN, condition: { ...WRITTEN.condition, ...about } } as unknown as Parameters<typeof conditionLines>[0],
      'r-1',
      'plan',
      false,
    );
  const said = lines({ reason: 'Queued', subject: '#12', link: 'https://example.com/12' });
  assert.ok(said[0]?.includes('Queued') && said[0].includes('#12'), said[0]);
  assert.ok(
    said.some((l) => l.trim() === 'https://example.com/12'),
    said.join('\n'),
  );
  const bare = lines({ reason: null, subject: null, link: null });
  assert.equal(bare.length, said.length - 1);
  assert.doesNotMatch(bare.join('\n'), /null|undefined/);
});

test('nemia condition with no step prints where the duty stands and, while it is not done, the command that says it is', () => {
  const linesOf = (state: 'done' | 'failed') =>
    dutyLines({ duty: { name: 'preview-gone', phase: 'teardown', try: 2, state, reason: state === 'done' ? null : 'Failed' } }, 'r-1').join(
      '\n',
    );
  assert.ok(linesOf('failed').includes('nemia condition r-1 preview-gone --status True'));
  assert.ok(!linesOf('done').includes('--status'));
});

test('nemia approve --off prints the approval taken back, that the step waits at its gate again with the command to approve it, and where it was set aside', () => {
  const given = { step: 'ship', try: 1, at: 't', message: null, file: 'done/approve-ship-1', loop: false, caps: [] };
  const lines = approveLines({ ...given, takenBack: { at: 'u' } }, 'r-1', false);
  assert.ok(lines[0]?.includes('nemia approve r-1 ship'), lines[0]);
  assert.ok(lines[0]?.includes('taken back'), lines[0]);
  assert.equal(lines.at(-1), '   done/approve-ship-1');
  const accepted = approveLines({ ...given, loop: true, takenBack: { at: 'u' } }, 'r-1', false);
  assert.ok(accepted[0]?.includes('acceptance'), accepted[0]);
  assert.ok(accepted[0]?.includes('nemia retry r-1 ship --round'), accepted[0]);
  const stray = approveLines({ ...given, stray: true, takenBack: { at: 'u' } }, 'r-1', false);
  assert.ok(stray[0]?.includes('read as no approval'), stray[0]);
});

test('nemia retry --off, and with --round, prints the ask taken back, the command that asks it again, and where it was set aside', () => {
  const typed = { runId: 'r-1', step: 'implement', round: false, mode: 'continue', answered: false };
  const tried = retryLines({ try: 3, file: 'done/retry-implement-3', takenBack: { at: 'u' } }, typed);
  assert.ok(tried[0]?.includes('taken back'), tried[0]);
  assert.ok(tried[0]?.includes('try 3 of implement'), tried[0]);
  assert.ok(tried[0]?.includes('nemia retry r-1 implement'), tried[0]);
  assert.equal(tried.at(-1), '   done/retry-implement-3');
  const round = retryLines(
    { step: 'review', round: 4, file: 'done/round-review-4', takenBack: { at: 'u' } },
    { ...typed, step: 'review', round: true },
  );
  assert.ok(round[0]?.includes('round 4 of review'), round[0]);
  assert.ok(round[0]?.includes('nemia retry r-1 review --round'), round[0]);
  assert.equal(round.at(-1), '   done/round-review-4');
});

test('nemia refresh --base --off prints the merge taken back, the command that asks it again, and where it was set aside', () => {
  const lines = refreshLines(
    { step: 'review', target: 'implement', round: 2, file: 'done/merge-implement-3', takenBack: { at: 'u' } },
    'r-1',
    true,
  );
  assert.ok(lines[0]?.includes('taken back'), lines[0]);
  assert.ok(lines[0]?.includes('nemia refresh r-1 review --base'), lines[0]);
  assert.equal(lines.at(-1), '   done/merge-implement-3');
});

test('nemia say prints where the words went, then the words fenced longer than any run of backticks in them', () => {
  const lines = sayLines({ at: 't', attempt: 2, text: 'use ``` here', after: null, try: 1, taskId: 'task-1' }, 'r-1', 'implement');
  assert.match(lines[0] ?? '', /said to implement, try 1, attempt 2, at t — journalled on task-1/);
  assert.deepEqual(lines.slice(1), ['   ````text', '   use ``` here', '   ````']);
  const kept = { at: 't', attempt: 1, text: 'x', after: null, kept: true } as const;
  for (const [answer, tryNo] of [
    [{ ...kept, try: 1, taskId: null }, 1],
    [{ ...kept, try: 2, taskId: 'task-2' }, 2],
  ] as const)
    assert.match(sayLines(answer, 'r-1', 'review')[0] ?? '', new RegExp(`kept for review, try ${tryNo}, at t — not delivered`));
});

test('cancel, hold, route, refresh and wait print what they did off the answer', () => {
  assert.deepEqual(cancelLines({ id: 'r-1', plan: { kind: 'finished', status: 'succeeded' } } as never), [
    'r-1  already succeeded — nothing to stop',
  ]);
  assert.match(holdLines({ id: 'r-1', lifted: false, hold: { until: [], why: 'legal' } } as never)[0] ?? '', /nemia hold r-1 --off/);
  assert.match(holdLines({ id: 'r-1', lifted: false, hold: { until: ['a', 'b'] } } as never)[0] ?? '', /held until a and b succeed/);
  assert.deepEqual(routeLines({ step: 'review', try: 2, route: 'fix', file: 'f' } as never, 'r-1'), [
    'r-1  routed: try 2 of review takes fix — the next tick files what its routes start',
    '   f',
  ]);
  assert.match(refreshLines({ drift: [] }, 'r-1', false)[0] ?? '', /asked: the new revisions/);
  assert.deepEqual(waitLines({ ended: 'bound', lines: [], cursor: '40' }), ['cursor: 40']);
});

test('pause, pause --now and pause-timeout print what they did or would do', () => {
  const pause = { at: 't', by: 'ann', why: 'upgrade' };
  assert.match(pauseLines({ pause }, '')[0] ?? '', /paused since t by ann: upgrade — .*nemia resume resumes it/);
  const now = nowLines([{ run: 'r-1', step: 'implement', kind: 'session' }] as never, false, 'It costs a call.');
  assert.match(now[0] ?? '', /would pause the store and cut 1/);
  assert.equal(now.at(-1), 'nemia pause --now --yes does it.');
  assert.deepEqual(timeoutLines({ timeout: { ms: 600_000, set: false }, wrote: false }), [
    "the store's pause timeout is 10m (the default)",
  ]);
  assert.match(timeoutLines({ timeout: { ms: 900_000, set: true }, wrote: true })[0] ?? '', /is now 15m/);
});

/** A run of the test team's `dev` as a start answers it, in the factory `acme` on `/r`, its workflow's files copied. */
const DEV: NonNullable<RunStarted['run']> = {
  steps: [
    { name: 'implement', agent: 'implementer' },
    { name: 'review', agent: 'reviewer' },
    { name: 'ship', agent: 'shipper' },
  ],
  factory: 'acme',
  repo: '/r',
  repository: true,
  workflow: 'dev',
  workspace: '/r',
  workflowFiles: '/s/runs/r-1/workflow/5b5d',
  branch: 'main',
};

test('nemia start prints the run it started, worded off the answer, line for line as it printed the api’s lines', () => {
  const rows: [string, RunStarted, string[]][] = [
    [
      'a brief with a model, a gate, an input and a label',
      {
        id: 'r-1',
        run: {
          ...DEV,
          inputs: { names: ['notes.md'], dir: '/s/runs/r-1/inputs' },
          gated: ['implement'],
          models: { implement: 'sonnet' },
          labels: { team: 'core', area: 'cache' },
        },
      },
      [
        'r-1  3 step(s): implement (implementer) → review (reviewer) → ship (shipper)',
        'factory: acme, on /r',
        'workspace: /r',
        'inputs: notes.md — copied into /s/runs/r-1/inputs',
        'workflow files: copied into /s/runs/r-1/workflow/5b5d',
        'gated at: implement — nothing after it is filed until nemia approve r-1 <step>, once it has signed off',
        "models: implement=sonnet — for this run alone; its other steps run on their agents'",
        'labels: area=cache,team=core',
        "run 'nemia tick' (or 'nemia up') to start it",
      ],
    ],
    [
      'a card queued, its retired repo:, started by hand though it waits on a card, after a run, reading two, a label not inherited, in a paused store',
      {
        id: 'r-2',
        card: 'cache-card',
        queueLeft: 'queued: 2026-11-01',
        ignoredRepo: '/old/place',
        waitedOn: ['first-card'],
        succeeded: ['r-0'],
        hints: ['dev/implement.md still writes `nudge`'],
        paused: { pause: { at: 't', by: 'ann', why: 'upgrade' }, finishing: [], parked: [], held: [] },
        run: {
          ...DEV,
          from: 'cache-card',
          after: ['r-0'],
          context: ['r-0', 'r-9'],
          labelsLeftOut: [
            {
              key: 'team',
              values: [
                { run: 'r-0', value: 'core' },
                { run: 'r-9', value: 'edge' },
              ],
            },
          ],
        },
      },
      [
        'r-2  3 step(s): implement (implementer) → review (reviewer) → ship (shipper)',
        'from inbox card cache-card — kept in the inbox, listed as started',
        "queued: 2026-11-01: the tick does not start it again while r-2's record stands; take the line off with nemia inbox queue cache-card --off",
        'factory: acme, on /r',
        'workspace: /r',
        'workflow files: copied into /s/runs/r-1/workflow/5b5d',
        'waits on: r-0 — nothing is filed until each has succeeded (nemia release <run> lets one go)',
        'reads: r-0 — handed what it concluded, as context; not waited on',
        "reads: r-9, still in flight — what it has when this run's steps are filed is handed, not succeeded, not judged",
        'label team not inherited: r-0 has team=core, r-9 has team=edge — set it with nemia label runs/r-2 team=<value>',
        "run 'nemia tick' (or 'nemia up') to start it",
        'Paused since t by ann: upgrade — nothing runs and nothing new starts; nemia resume resumes it: nothing of this run is filed until then',
        'dev/implement.md still writes `nudge`',
        "the card's repo: /old/place is retired and was not read — its factory places the run (nemia edit factories/<factory>); delete the line",
        'started although cache-card waits on first-card, not succeeded yet — its run starts from the base as it is now, without their work',
      ],
    ],
    [
      'a folder run that mounts, writes and leaves out folders and volumes, its --repo having only found the factory',
      {
        id: 'r-3',
        repoFoundFactory: '/elsewhere',
        notMounted: ['/gone'],
        notVolumes: ['/v-gone'],
        run: {
          ...DEV,
          repository: false,
          workspace: '/s/runs/r-3/work',
          mounts: ['/a', '/b'],
          writable: [{ path: '/b', steps: ['implement'] }],
          volumes: ['/v-read'],
          writableVolumes: [
            { path: '/v-mine', steps: ['implement', 'review'] },
            { path: '/v-none', steps: [] },
          ],
          settings: ['team-hooks'],
          cards: { names: ['spec'], dir: '/s/runs/r-3/inputs/cards' },
          carriedFiles: '/s/runs/r-3/carried/9e88',
        },
      },
      [
        'r-3  3 step(s): implement (implementer) → review (reviewer) → ship (shipper)',
        'factory: acme',
        '--repo /elsewhere only found the factory acme: dev works on /r',
        'mounts: /a, /b — read-only, for every local step but where written below',
        'writable: /b — for implement alone',
        "not mounted: /gone — of the factory's repositories, and no directory now; start again once it is there",
        'volumes: /v-read — read-only, for every local step',
        "volume: /v-mine — writable for implement, review, read-only for every other local step; not the run's workspace: nothing commits or lands what a step writes there",
        "volume: /v-none — writable, and read-only for every step here, since none writes; not the run's workspace: nothing commits or lands what a step writes there",
        "not mounted: /v-gone — of the factory's volumes, and no directory now; start again once it is there",
        "harness settings: team-hooks — for every step on their harness, beneath its agent's own",
        'workspace: /s/runs/r-3/work — a folder per step, made as each is filed, with no git repository',
        'cards: spec — copied into /s/runs/r-3/inputs/cards',
        'workflow files: copied into /s/runs/r-1/workflow/5b5d',
        'carried files: copied into /s/runs/r-3/carried/9e88',
        "run 'nemia tick' (or 'nemia up') to start it",
      ],
    ],
    [
      'a step with no agent beside one with, two gated and two endings, each said in the plural',
      {
        id: 'r-5',
        run: {
          ...DEV,
          steps: [{ name: 'build', agent: 'plain' }, { name: 'judge' }],
          gated: ['build', 'judge'],
        },
      },
      [
        'r-5  2 step(s): build (plain) → judge',
        'factory: acme, on /r',
        'workspace: /r',
        'workflow files: copied into /s/runs/r-1/workflow/5b5d',
        'gated at: build, judge — nothing after each is filed until nemia approve r-5 <step>, once it has signed off',
        "run 'nemia tick' (or 'nemia up') to start it",
      ],
    ],
    [
      'an api that says nothing of the run',
      { id: 'r-4' },
      ["r-4  started on the daemon — nemia get runs/r-4 reads it, and the daemon's next pass files its first step"],
    ],
  ];
  for (const [what, answer, lines] of rows) assert.deepEqual(startedLines(answer, new Date('2026-11-12T00:00:00Z')), lines, what);
});

/** What the engine forgot of a run's tasks: none. */
const NO_TASKS = { forgotten: [], waiting: [], why: [], refused: [], refusedWhy: [], left: [], journalBytes: 0, feedLines: 0 };

/** What became of a run's files and transcripts where nothing is left of either. */
const NOTHING_KEPT = {
  products: { fate: 'delete', files: 0, bytes: 0 },
  transcripts: { removed: 0, bytes: 0, left: [] },
} satisfies Pick<RunRemoved, 'products' | 'transcripts'>;

/** The end of a line of a run whose worktrees, files and branches left nothing to say. */
const BARE = 'forgotten: no worktrees; no branches left';

test('nemia delete runs says the files it kept and how to list them, and each transcript it left with its path and why', () => {
  const line = (id: string, more: Partial<RunRemoved>) => forgottenLine({ id, removed: true, engine: null, ...NOTHING_KEPT, ...more });
  assert.equal(line('r-1', {}), `r-1  ${BARE}`);
  assert.equal(
    line('r-1', { products: { fate: 'keep', files: 2, bytes: 2048 } }),
    `r-1  ${BARE}; kept 2 files its steps produced (2.0 KB): nemia get products -A --field-selector spec.run=r-1`,
  );
  const left = line('r-1', {
    transcripts: {
      removed: 1,
      bytes: 10,
      left: [
        { path: '~/.claude/projects/x/s.jsonl', reason: 'UsersOwn' },
        { path: '/w/engine/t.jsonl', reason: 'Named', tasks: ['r-2-make'] },
      ],
    },
  });
  for (const word of ['left 2 transcripts', '~/.claude/projects/x/s.jsonl', '/w/engine/t.jsonl', 'r-2-make'])
    assert.ok(left.includes(word), word);
});

test('nemia delete runs says that a session still ending may leave a transcript in the own folder, and nothing of one where none is', () => {
  const ending = { removed: 0, bytes: 0, left: [], waiting: 1 };
  const line = forgottenLine({ id: 'r-1', removed: true, engine: null, ...NOTHING_KEPT, transcripts: ending });
  assert.match(line, /your own folder/);
});

test('nemia delete factories says what holds the delete: each run it waits on, and why the last pass stopped', () => {
  const deletion = {
    name: 'mill',
    state: 'removing',
    products: 'keep',
    cancelRuns: false,
    askedAt: '2026-12-31T10:00:00.000Z',
    runs: { removed: 1, left: 0 },
    kept: { files: 0, bytes: 0 },
    transcripts: { left: 0, folders: [] },
    waiting: [],
  } satisfies FactoryDeletion;
  assert.deepEqual(heldLines(deletion), []);
  const [waits, stopped] = heldLines({ ...deletion, waiting: [{ run: 'r-1', why: 'r-2 waits on it' }], message: 'EACCES: one.png' });
  assert.match(waits, /r-1.*r-2 waits on it/);
  assert.match(stopped, /EACCES: one\.png/);
});

test('nemia delete runs prints the run it forgot in one line, worded off the answer, as it printed the api’s line', () => {
  const rows: [string, RunRemoved, string][] = [
    [
      'a cancelled run with nothing cut',
      {
        id: 'r-1',
        removed: true,
        ...NOTHING_KEPT,
        engine: null,
        worktrees: [],
        handedOff: [],
        gone: [],
        files: ['runs/r-1.json', 'runs/r-1/'],
        branches: [],
      },
      'r-1  forgotten: no worktrees; removed runs/r-1.json, runs/r-1/; no branches left',
    ],
    [
      'worktrees removed, handed off and gone; each branch’s fate; the engine’s tasks forgotten, waiting and refused',
      {
        id: 'r-2',
        removed: true,
        ...NOTHING_KEPT,
        engine: {
          ...NO_TASKS,
          forgotten: ['r-2-implement'],
          journalBytes: 2048,
          feedLines: 1,
          left: ['~/.claude/projects/x'],
          waiting: ['r-2-review'],
          why: ['still running'],
          refused: ['r-2-ship'],
          refusedWhy: ['not settled'],
          marker: 'runs/r-2.forgetting',
        },
        worktrees: ['/w/a', '/w/b'],
        handedOff: [{ step: 'implement', branch: 'wf/r-2/implement', commit: 'abcdef1234' }],
        gone: ['/w/c'],
        files: ['runs/r-2.json'],
        branches: [
          { branch: 'wf/r-2/a', deleted: true, why: 'merged' },
          { branch: 'wf/r-2/b', deleted: true, why: 'forced' },
          { branch: 'wf/r-2/c', deleted: false, why: 'default' },
          { branch: 'wf/r-2/d', deleted: false, why: 'unmerged' },
          { branch: 'wf/r-2/e', deleted: false, why: { git: 'checked out at /x' } },
          { branch: 'wf/r-2/f', deleted: false, why: { unread: 'timed out' } },
        ],
        base: 'main',
        repo: '/r',
        isolate: true,
      },
      [
        'r-2  forgotten: removed 2 worktrees, committed what implement left uncommitted on wf/r-2/implement as abcdef1, 1 worktree was already gone',
        'removed runs/r-2.json',
        'deleted wf/r-2/a (merged into main), wf/r-2/b (not merged into main, forced)',
        'kept wf/r-2/c — branches are kept unless asked: --delete-branches deletes those merged into main',
        'kept wf/r-2/d: not merged into main — --force-unmerged deletes it, and the work on it',
        'kept wf/r-2/e: git would not delete it — checked out at /x',
        "kept wf/r-2/f: the place's remove did not answer — timed out; nemia delete runs/r-2 again deletes it once it does",
        'the engine forgot 1 task of it (2.0 KB of journal, 1 feed line)',
        'it left ~/.claude/projects/x',
        "1 task of it waits — still running — and the daemon's passes forget it once it settles, from runs/r-2.forgetting",
        'the engine refused to forget 1 task of it: not settled runs/r-2.forgetting keeps their ids and the daemon asks again each pass; settle what the engine refused on it, and the next pass lifts it',
      ].join('; '),
    ],
    [
      'a run on the base itself, and a folder run whose workflow was never frozen',
      {
        id: 'r-3',
        removed: true,
        ...NOTHING_KEPT,
        engine: null,
        worktrees: [],
        handedOff: [],
        gone: [],
        files: [],
        branches: [],
        repo: '/r',
        isolate: false,
      },
      'r-3  forgotten: no worktrees, it worked in /r itself; no branch of its own',
    ],
    [
      'a folder run',
      {
        id: 'r-4',
        removed: true,
        ...NOTHING_KEPT,
        engine: null,
        files: ['runs/r-4.json'],
        folder: true,
        unfrozen: 'its folder does not read',
      },
      'r-4  forgotten: a folder run, whose steps worked in its own directory — no worktrees, no branches; removed runs/r-4.json; its workflow was never frozen, and its folder does not read',
    ],
    [
      'a run whose workflow was never frozen, its folder not read',
      {
        id: 'r-5',
        removed: true,
        ...NOTHING_KEPT,
        engine: null,
        worktrees: [],
        handedOff: [],
        gone: [],
        files: ['runs/r-5.json'],
        branches: [],
        unfrozen: 'no workflow folder at /wf/dev',
      },
      'r-5  forgotten: no worktrees; removed runs/r-5.json; no branches left; its workflow was never frozen, and no workflow folder at /wf/dev',
    ],
    [
      'an engine that refused the whole call: the marker kept, for a person to remove',
      {
        id: 'r-6',
        removed: true,
        ...NOTHING_KEPT,
        engine: { ...NO_TASKS, refusal: 'forget: the store is read-only.', marker: 'runs/r-6.forgetting' },
        worktrees: [],
        handedOff: [],
        gone: [],
        files: [],
        branches: [],
      },
      [
        'r-6  forgotten: no worktrees',
        'no branches left',
        'the engine refused to forget its tasks: forget: the store is read-only. runs/r-6.forgetting keeps their ids and the daemon asks again each pass; settle what the engine refused on it, and the next pass lifts it',
      ].join('; '),
    ],
  ];
  for (const [what, answer, line] of rows) assert.equal(forgottenLine(answer), line, what);
});
