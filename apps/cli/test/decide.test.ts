/**
 * `nemia decide`, a verb of the client's own, on a stub server that answers `GET /api/health` and `GET /api/runs/:runId/decision` as the
 * api does (`objects`' `RunDecision`): the screen printed off the read, the fixes of what stops it and its commands one
 * numbered list; at a terminal the one picked run as the client runs each verb, what it leaves open asked first and a yes where it is
 * confirmed, stopping at the first that fails, a `git` one printed and never run; off a terminal nothing run; every diff asked
 * whole (`?diffs=*`). `--sensitive <globs>` sent as the read's `?sensitive=`, and refused with no glob or given twice, exit
 * 2, before any read.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { scratch } from 'test-kit/scratch';
import { decide, decisionLines, type DecideIo } from '../src/objects/decide.ts';
import { Refused } from '../src/refused.ts';
import { ambient } from './ambient.ts';

const used = {
  usage: null,
  used: '12 responses',
  cost: '$0.40',
  costUsd: 0.4,
  apiMs: null,
  toolMs: null,
  read: null,
  peak: null,
  rebuilt: 0,
};

/** An act as the api serves it, its line and its call worked out by it. */
const act = (command: string, args: Record<string, unknown>, line: string) => ({ command, args, line, call: null });
const v = (value: string | boolean) => ({ value });
/** A stop as the api serves it, its fixes each a name and its acts, or a hint. */
const stop = (reason: string, message: string, remedies: unknown[]) => ({ reason, message, remedies, pressable: true });

/** What the stub answers for each run: one with something to decide, one waiting on another. */
const DECISIONS: Record<string, unknown> = {
  'r-1': {
    standings: [
      { branch: 'wf/r-1/plan', where: 'ahead', commits: 2, said: 'ahead of main by 2 commits', stat: '3 files: +14 −1', merge: null },
    ],
    touched: [
      {
        branch: 'wf/r-1/plan',
        radius: {
          changes: [{ path: 'src/a.ts', added: 14, removed: 1 }],
          groups: [{ name: 'src', files: 1, added: 14, removed: 1, binary: 0 }],
          agentFacing: [],
          checkAffecting: ['package.json'],
          lessons: [],
        },
      },
    ],
    lesson: { said: 'the run wrote nothing where the next agent reads', state: 'nothing' },
    sensitive: [{ branch: 'wf/r-1/plan', files: [{ path: 'package.json', lines: ['+  "x": 1'], cut: 0 }], error: null }],
    used: { plan: used },
    total: used,
    cost: '$0.40',
    overBudget: null,
    skills: [],
    unloaded: null,
    commands: [
      {
        label: 'approve',
        command: 'nemia approve r-1 plan',
        act: act('approve', { runId: v('r-1'), step: v('plan') }, 'nemia approve r-1 plan'),
        said: 'lets what follows be filed',
        step: 'plan',
      },
      {
        label: 'send back',
        command: "nemia retry r-1 plan --message '<objection>'",
        act: act(
          'retry',
          { runId: v('r-1'), step: v('plan'), message: { open: 'objection' } },
          "nemia retry r-1 plan --message '<objection>'",
        ),
        said: null,
        step: 'plan',
      },
      { label: 'merge it', command: 'git -C /repo merge --no-ff wf/r-1/plan', act: null, said: null, step: null },
    ],
    awaiting: { branches: ['wf/r-1/plan'], direct: false },
    collisions: null,
  },
  'r-2': {
    waiting: {
      runs: [{ run: 'r-1', missing: false, cancelledAt: null, failed: false }],
      word: 'waiting on r-1',
      message: 'nothing to decide yet',
      blockers: [],
      waitingOnYou: false,
    },
  },
};

/** r-4, past its budget with a git merge beside its fixes; r-5, waiting on a run that failed. */
const blockedOn = {
  step: 'plan',
  blocker: stop('OverBudget', 'Its session failed, and its tries have cost $4.00 of its $3 budget.', [
    {
      name: 'Raise its budget and go on',
      acts: [
        act('retry', { runId: v('r-4'), step: v('plan'), budget: { open: 'amount' } }, "nemia retry r-4 plan --budget '<amount>'"),
        act('cancel', { runId: v('r-4') }, 'nemia cancel r-4'),
      ],
    },
    { name: 'Allow the call in a new run', hint: 'Add Bash(pytest:*) to its allowedTools:.' },
  ]),
};
/** What stops a join of r-4: a part whose run was cancelled. */
const stoppedPart = {
  step: 'gather',
  part: 'api',
  blocker: stop('RunCancelled', 'r-6 was cancelled.', [
    { name: 'Go on without it', acts: [act('release', { runId: v('r-6') }, 'nemia release r-6')] },
  ]),
};
DECISIONS['r-4'] = {
  ...(DECISIONS['r-1'] as object),
  blockers: [blockedOn, stoppedPart],
  commands: [{ label: 'merge it', command: 'git -C /repo merge x', act: null, said: null, step: null }],
};
DECISIONS['r-5'] = {
  waiting: {
    runs: [{ run: 'r-1', missing: false, cancelledAt: null, failed: true }],
    word: 'waiting on r-1 (failed)',
    message: null,
    blockers: [
      stop('RunFailed', 'r-1 failed, and a failed run does not succeed on its own.', [
        { name: 'Go on without it', acts: [act('release', { runId: v('r-1') }, 'nemia release r-1')] },
        { name: 'Cancel this run', acts: [act('cancel', { runId: v('r-5') }, 'nemia cancel r-5')] },
      ]),
    ],
    waitingOnYou: true,
  },
};

/** The paths the stub was asked, in order. */
const asked: string[] = [];
const stub = http.createServer((req, res) => {
  asked.push(req.url ?? '');
  const id = /^\/api\/runs\/([^/?]+)\/decision(?:\?.*)?$/.exec(req.url ?? '')?.[1];
  const body = req.url === '/api/health' ? { ok: true } : id !== undefined ? DECISIONS[id] : undefined;
  res.writeHead(body === undefined ? 404 : 200, { 'content-type': 'application/json' });
  res.end(
    JSON.stringify(
      body ?? {
        kind: 'Status',
        apiVersion: 'nemia/v1',
        status: 'Failure',
        code: 404,
        reason: 'NotFound',
        message: `no run ${id}: list the runs with nemia get runs`,
      },
    ),
  );
});
await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
afterAll(() => {
  stub.closeAllConnections();
  stub.close();
});

const root = path.join(scratch('nemia-decide-'), 'store');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(stub.address() as AddressInfo).port}` }));
/** What `decide` reads the store by: the stub's, no daemon started, and none of the daemon's per-session variables (`ambient`). */
const env = { ...ambient(), WF_ROOT: root, NEMIA_DAEMON_START: 'off' };

/** An io whose output is kept, its input the lines given, and every command run recorded. */
function ioOf(interactive: boolean, lines: readonly string[] = [], code = 0) {
  const input = new PassThrough();
  input.end(lines.map((line) => `${line}\n`).join(''));
  const output = new PassThrough();
  let said = '';
  output.on('data', (chunk) => (said += chunk));
  const ran: (readonly string[])[] = [];
  const io: DecideIo = {
    input,
    output,
    interactive,
    run: async (argv) => {
      ran.push(argv);
      return code;
    },
  };
  return { io, ran, said: () => said };
}

test('off a terminal, the screen of the decision is printed off the api read, its commands numbered, and nothing is run', async () => {
  const { io, ran, said } = ioOf(false);
  assert.equal(await decide(['r-1'], io.run, io, env), 0);
  const read = asked.find((url) => url.startsWith('/api/runs/r-1/decision'));
  assert.ok(read !== undefined, 'it read the decision of the api');
  assert.equal(new URL(read, 'http://x').searchParams.get('diffs'), '*', 'it asked every diff whole, the screen printing them in full');
  const out = said();
  assert.match(out, /^r-1$/m);
  assert.match(out, /touched {2}wf\/r-1\/plan: 1 file/);
  assert.match(out, /check-affecting: package\.json/);
  assert.match(out, /lesson {2}the run wrote nothing where the next agent reads/);
  assert.match(out, /in full {2}wf\/r-1\/plan: package\.json/);
  assert.match(out, /wf\/r-1\/plan {2}ahead of main by 2 commits {2}3 files: \+14 −1/);
  assert.match(out, /^ {2}1\. approve: nemia approve r-1 plan/m);
  assert.match(out, /^ {2}3\. merge it: git -C \/repo merge --no-ff wf\/r-1\/plan/m);
  assert.deepEqual(ran, []);
});

test('at a terminal, the command picked runs as the client runs that verb, its placeholder asked first', async () => {
  const { io, ran } = ioOf(true, ['2', 'too broad', 'yes']);
  assert.equal(await decide(['r-1'], io.run, io, env), 0);
  assert.deepEqual(ran, [['retry', 'r-1', 'plan', '--message', 'too broad']]);
});

test('at a terminal, a git command picked is printed for the person and never run; Enter runs none', async () => {
  const git = ioOf(true, ['3']);
  assert.equal(await decide(['r-1'], git.io.run, git.io, env), 0);
  assert.deepEqual(git.ran, []);
  assert.match(git.said(), /yours to type: git -C \/repo merge/);
  const none = ioOf(true, ['']);
  assert.equal(await decide(['r-1'], none.io.run, none.io, env), 0);
  assert.deepEqual(none.ran, []);
});

test('the fixes are numbered first and the commands on from them, a hint beside them with no number', async () => {
  const { io, said } = ioOf(false);
  assert.equal(await decide(['r-4'], io.run, io, env), 0);
  const lines = said().split('\n');
  const from = lines.indexOf('  plan is stopped (OverBudget)');
  assert.deepEqual(lines.slice(from + 1, from + 13), [
    '    Its session failed, and its tries have cost $4.00 of its $3 budget.',
    '    1. Raise its budget and go on  (recommended)',
    "      nemia retry r-4 plan --budget '<amount>'",
    '      nemia cancel r-4',
    '    Allow the call in a new run',
    '      Add Bash(pytest:*) to its allowedTools:.',
    '  gather is stopped by part api (RunCancelled)',
    '    r-6 was cancelled.',
    '    2. Go on without it  (recommended)',
    '      nemia release r-6',
    '',
    '  3. merge it: git -C /repo merge x',
  ]);
});

test('a fix picked asks its amount, then runs its commands in order, once confirmed, and stops at the first that fails', async () => {
  const both = ioOf(true, ['1', '9', 'yes']);
  assert.equal(await decide(['r-4'], both.io.run, both.io, env), 0);
  assert.deepEqual(both.ran, [
    ['retry', 'r-4', 'plan', '--budget', '9'],
    ['cancel', 'r-4'],
  ]);
  const failing = ioOf(true, ['1', '9', 'yes'], 3);
  assert.equal(await decide(['r-4'], failing.io.run, failing.io, env), 3);
  assert.equal(failing.ran.length, 1, 'the second is not run after the first failed');
  const unsure = ioOf(true, ['1', '9', '']);
  assert.equal(await decide(['r-4'], unsure.io.run, unsure.io, env), 0);
  assert.deepEqual(unsure.ran, [], 'no yes, nothing run');
  const wordy = ioOf(true, ['1', 'a lot']);
  await assert.rejects(decide(['r-4'], wordy.io.run, wordy.io, env), (err: unknown) => err instanceof Refused && err.code === 2);
  assert.deepEqual(wordy.ran, []);
});

test('a run waiting on one that failed is offered its ways on, picked as any other', async () => {
  const { io, ran, said } = ioOf(true, ['1', 'yes']);
  assert.equal(await decide(['r-5'], io.run, io, env), 0);
  assert.match(said(), /1\. Go on without it {2}\(recommended\)\n\s+nemia release r-1/);
  assert.deepEqual(ran, [['release', 'r-1']]);
});

test('a run waiting on another says what it waits on, and offers nothing', async () => {
  const { io, ran, said } = ioOf(true, ['1']);
  assert.equal(await decide(['r-2'], io.run, io, env), 0);
  assert.match(said(), /waiting on r-1/);
  assert.match(said(), /nothing to decide yet/);
  assert.deepEqual(ran, []);
});

test("--sensitive <globs> is sent as the read's ?sensitive=, as typed", async () => {
  const { io } = ioOf(false);
  assert.equal(await decide(['r-1', '--sensitive', 'src/**,*.json'], io.run, io, env), 0);
  const read = [...asked].reverse().find((url) => url.startsWith('/api/runs/r-1/decision'));
  assert.equal(new URL(read ?? '', 'http://x').searchParams.get('sensitive'), 'src/**,*.json');
});

test('REFUSED: --sensitive with no glob, with only commas or twice, a flag it does not take, no run and an unknown run, each exit 2; all but the last before any read', async () => {
  const before = asked.length;
  for (const args of [
    ['r-1', '--sensitive'],
    ['r-1', '--sensitive', 'a', '--sensitive=b'],
    ['r-1', '--sensitive', ' , '],
    ['r-1', '--json'],
    [],
  ]) {
    const { io } = ioOf(false);
    await assert.rejects(decide(args, io.run, io, env), (err: unknown) => err instanceof Refused && err.code === 2, args.join(' '));
  }
  assert.equal(asked.length, before, 'refused before any read');
  const { io } = ioOf(false);
  await assert.rejects(decide(['r-9'], io.run, io, env), (err: unknown) => {
    assert.ok(err instanceof Refused, String(err));
    assert.equal(err.code, 2);
    assert.equal(err.reason, 'NotFound');
    return true;
  });
});

/** A hold on a run, as the api says it (`RunHolding`). */
const holding = {
  at: '2026-11-13T10:00:00.000Z',
  runs: [],
  word: 'held',
  message: 'nothing of r-3 is filed until a person lifts it',
  blockers: [],
  waitingOnYou: false,
};

test('the decision of a run that is no choice yet is said in its words, its hold, the cap that holds it, or why nothing is left', () => {
  const waiting = { runs: [], word: 'waiting on r-1', message: 'nothing to decide yet', blockers: [], waitingOnYou: false };
  assert.deepEqual(decisionLines('r-3', { waiting, holding }), [
    'r-3',
    '',
    '  waiting on r-1',
    '  nothing to decide yet',
    '  held as well',
    '  nothing of r-3 is filed until a person lifts it',
    '  nemia hold r-3 --off lifts it',
  ]);
  assert.deepEqual(decisionLines('r-3', { holding }), [
    'r-3',
    '',
    '  held',
    '  nothing of r-3 is filed until a person lifts it',
    '  nemia hold r-3 --off lifts it',
  ]);
  assert.deepEqual(decisionLines('r-3', { running: true, held: { inFlight: 2, cap: 2 } }), [
    'r-3',
    '',
    '  held at the cap on runs in flight: 2 in flight of 2',
    '  still running — nothing to decide yet',
  ]);
  assert.deepEqual(decisionLines('r-3', { running: true }), ['r-3', '', '  still running — nothing to decide yet']);
  assert.deepEqual(decisionLines('r-3', { nothing: 'cancelled — nothing to decide' }), ['r-3', '', '  cancelled — nothing to decide']);
});

test('the decision of a run to decide is said in its order: over budget, touched, the lesson, in full, used, standings, commands', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const lines = decisionLines('r-1', { ...d, overBudget: 'OVER BUDGET: plan' });
  const at = (start: string) => lines.findIndex((line) => line.trimStart().startsWith(start));
  const order = [at('OVER BUDGET'), at('touched  '), at('lesson  '), at('in full  '), at('used  '), at('wf/r-1/plan  ahead'), at('1. ')];
  assert.ok(
    order.every((n, i) => n >= 0 && (i === 0 || n > (order[i - 1] ?? -1))),
    `${JSON.stringify(order)}\n${lines.join('\n')}`,
  );
});

test('the skills the sessions loaded are said after what they consumed, a read by path marked, then the line for a skill the brief names', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const lines = decisionLines('r-1', {
    ...d,
    skills: [
      { step: 's', try: 1, skill: 'look', by: 'tool', origin: 'repository', file: null },
      { step: 's', try: 1, skill: 'grill-me', by: 'path', origin: null, file: '/h/grill-me/SKILL.md' },
    ],
    unloaded: { skills: ['tsverify'], said: 'The brief names tsverify, which no session of this run loaded.' },
  });
  const at = (start: string) => lines.findIndex((line) => line.trimStart().startsWith(start));
  assert.ok(lines.some((l) => l.includes('s try 1: look (repository)')));
  assert.ok(lines.some((l) => l.includes('s try 1: grill-me (origin not known, read by path)')));
  const order = [
    at('used  '),
    at('skills  s try 1: look'),
    at('skills  s try 1: grill-me'),
    at('skills  The brief'),
    at('wf/r-1/plan  ahead'),
  ];
  assert.ok(
    order.every((n, i) => n >= 0 && (i === 0 || n > (order[i - 1] ?? -1))),
    JSON.stringify(order),
  );
});

test('the files a step waiting on you handed on are said before its questions, each with its sentence and its before', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const before = { path: 'web/card.png', from: 'base', url: '/b' } as const;
  const lines = decisionLines('r-1', {
    ...d,
    files: [{ step: 'plan', files: [{ path: 'web/card.png', relativePath: 'web/card.png', says: 'The title wraps.', before }] }],
    questions: [{ step: 'plan', questions: [] }],
  });
  const from = lines.indexOf('  plan handed on:');
  assert.deepEqual(lines.slice(from, from + 6), [
    '  plan handed on:',
    '    web/card.png',
    '      The title wraps.',
    "      before: web/card.png at the run's base",
    '',
    '  plan asks:',
  ]);
});

test('the files a gate only shows are said apart from those it asks about, each with its content, and how many more there are', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1];
  const shown = (path: string, content: string | null) => ({
    path,
    change: 'added' as const,
    content,
    kind: 'other' as const,
    before: null,
    after: null,
  });
  const asked = { ...shown('prices.json', `100644:${'a'.repeat(40)}`), change: 'modified' as const, accepted: false };
  const files = {
    base: 'b0',
    head: 'h0',
    message: null,
    items: [asked],
    kept: [],
    unasked: [shown('new.png', `100644:${'c'.repeat(40)}`)],
    unaskedMore: 7,
  };
  const lines = decisionLines('r-1', { ...d, gateFiles: [{ step: 'plan', files }] });
  const at = (said: RegExp) => lines.findIndex((l) => said.test(l));
  const order = [
    at(/modified {2}prices\.json {2}a{12}$/),
    at(/--decline-file .*not accepted|not accepted .*--decline-file/),
    at(/added {2}new\.png {2}c{12}$/),
    at(/\b7 more$/),
  ];
  assert.ok(
    order.every((n, i) => n >= 0 && (i === 0 || n > (order[i - 1] ?? -1))),
    JSON.stringify(order),
  );
});

test('a run nobody is waited on lists the files its gate only shows, and asks no yes', () => {
  const shown = { path: 'new.png', change: 'added' as const, content: '100644:c0ffee', kind: 'other' as const, before: null, after: null };
  const files = { base: 'b0', head: 'h0', message: null, items: [], unasked: [shown] };
  const lines = decisionLines('r-1', { running: true, gateFiles: [{ step: 'plan', files }] });
  assert.ok(lines.some((l) => /added {2}new\.png {2}c0ffee$/.test(l)));
  assert.ok(lines.some((l) => l.includes('--decline-file')));
  assert.ok(!lines.some((l) => /asks a yes/.test(l)));
});

test('the questions a step waiting on you asks are said after the collisions and before the commands, numbered and lettered as --answer names them', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const option = (letter: string, label: string, meaning: string, recommended = false) => ({ letter, label, meaning, recommended });
  const lines = decisionLines('r-1', {
    ...d,
    questions: [
      {
        step: 'plan',
        questions: [
          {
            number: 1,
            field: 'open',
            title: 'How is the card cut?',
            body: 'It is big.',
            options: [option('a', 'small', 'The shape first.', true), option('b', 'whole', 'All of it.')],
            multiple: false,
          },
          {
            number: 2,
            field: 'open',
            title: 'Where do the answers go?',
            body: '',
            options: [option('a', 'retry', 'Into the next try.'), option('b', 'gate', '')],
            multiple: true,
          },
        ],
      },
    ],
  });
  const from = lines.indexOf('  plan asks:');
  assert.deepEqual(lines.slice(from, from + 11), [
    '  plan asks:',
    '  open:',
    '    1. How is the card cut?',
    '       It is big.',
    '       a  small — The shape first.  (recommended)',
    '       b  whole — All of it.',
    '       choose one, answer in your own words, or none (1=none)',
    '    2. Where do the answers go?',
    '       a  retry — Into the next try.',
    '       b  gate',
    '       choose one or more, answer in your own words, or none (2=none)',
  ]);
  assert.ok(from > lines.findIndex((line) => line.startsWith('  wf/r-1/plan  ahead')), lines.join('\n'));
  assert.ok(from < lines.findIndex((line) => line.startsWith('  1. approve:')), lines.join('\n'));
});

const BARE = { accepted: false, widenedBy: null, message: null, objects: [] };

test('a definition item that widens access says what it widens and how to answer it', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const lines = decisionLines('r-1', {
    ...d,
    changes: [
      {
        step: 'review',
        changes: [
          {
            node: 'apply-changes',
            kind: 'Proposal',
            action: 'create',
            name: 'fence',
            title: 'Let the agent run git diff',
            declined: false,
            accepted: false,
            widenedBy: ['allow Bash(git diff *)'],
            warnings: ['once applied, no undo writes it back'],
            message: null,
            objects: [{ kind: 'Agent', name: 'implementer', verb: 'update', access: null, fields: null }],
          },
        ],
      },
    ],
  });
  const from = lines.findIndex((line) => line.includes('apply-changes/fence'));
  assert.deepEqual(
    lines
      .slice(from + 1, from + 4)
      .map((l) => l.trim())
      .slice(0, 2),
    ['update Agent implementer', 'widens access: allow Bash(git diff *)'],
  );
  assert.ok(lines[from + 3]?.includes('--accept apply-changes/fence'), lines.join('\n'));
  assert.equal(lines[from + 4]?.trim(), 'to know: once applied, no undo writes it back');
});

test('the changes behind the gate of a step waiting on you are said before the commands, with the line that declines one', () => {
  const d = DECISIONS['r-1'] as Parameters<typeof decisionLines>[1] & { commands: unknown[] };
  const lines = decisionLines('r-1', {
    ...d,
    changes: [
      {
        step: 'next',
        changes: [
          { ...BARE, node: 'file-cards', kind: 'Card', action: 'create', name: 'tidy', title: 'Tidy the inbox', declined: false },
          { ...BARE, node: 'file-cards', kind: 'Card', action: 'patch', name: 'move', title: 'Move the reads', declined: true },
        ],
      },
    ],
  });
  const from = lines.findIndex((line) => line.startsWith('  next will carry out'));
  assert.ok(lines[from]?.includes('--decline <node>/<name>'), lines.join('\n'));
  assert.deepEqual(lines.slice(from + 1, from + 3), [
    '    create  file-cards/tidy  Tidy the inbox',
    '    patch  file-cards/move  Move the reads  (declined)',
  ]);
  assert.ok(from < lines.findIndex((line) => line.startsWith('  1. approve:')), lines.join('\n'));
});
