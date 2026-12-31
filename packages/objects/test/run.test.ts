/**
 * The run as one object (`src/run.ts`): a judged run decodes and encodes back equal, and its JSON is the orchestrator's byte for byte —
 * `fixtures/run.encoded.json` is what the orchestrator's own `Run` encoded `fixtures/run.json` to before the Schemas moved here, so a field
 * reordered, renamed or retyped in the move is seen. A state not among its words, or another kind, is refused at decode.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import {
  API_VERSION,
  GATE_BUDGETS_FROM,
  RUN_PHASES,
  joinCountWords,
  Run,
  RunList,
  RunRecordRead,
  RunSaid,
  RunSay,
  RunStatus,
  RunStepStatus,
  RunTimeline,
  StepCheck,
  StepRoute,
  StepTries,
  WAIT_ON,
} from 'objects';

const FIXTURES = path.join(import.meta.dirname, 'fixtures');
const read = (name: string) => fs.readFileSync(path.join(FIXTURES, name), 'utf8');

/** A run of two steps, `build` over its budget with a raise offered, `review` reading its output and looping back to it. */
const judged: unknown = JSON.parse(read('run.json'));

test('a judged run decodes through `Run` and encodes back equal, its JSON what the orchestrator encoded before the move', () => {
  const run = Schema.decodeUnknownSync(Run)(judged);
  assert.equal(run.apiVersion, API_VERSION);
  const encoded = Schema.encodeSync(Run)(run);
  assert.deepEqual(encoded, judged, 'encoded back equal');
  assert.deepEqual(Schema.decodeUnknownSync(Run)(encoded), run, 'and decodes again to the same run');
  assert.equal(`${JSON.stringify(encoded, null, 2)}\n`, read('run.encoded.json'), 'byte for byte');
});

test('a page of runs decodes as a RunList and encodes back equal, a run with its namespace and version and one served before it had them', () => {
  const old = judged as Run;
  assert.equal(Object.hasOwn(old.metadata, 'namespace'), false, 'the fixture is a run served before the Run had a namespace');
  assert.equal(Object.hasOwn(old.metadata, 'resourceVersion'), false, 'and before it had a resourceVersion');
  const placed = { ...old, metadata: { ...old.metadata, name: 'r-2', namespace: 'foo', resourceVersion: '0123456789abcdef' } };
  const page = {
    apiVersion: API_VERSION,
    kind: 'RunList',
    metadata: { continue: 'ci0y', remainingItemCount: 1 },
    items: [old, placed],
    unjudged: [{ name: 'r-3', error: 'its journal does not read' }],
  };
  const decoded = Schema.decodeUnknownSync(RunList)(page);
  assert.equal(decoded.items[1]?.metadata.namespace, 'foo');
  assert.equal(decoded.items[1]?.metadata.resourceVersion, '0123456789abcdef');
  assert.deepEqual(Schema.encodeSync(RunList)(decoded), page, 'encoded back equal');
  const { unjudged: _, ...judgedOnly } = page;
  assert.deepEqual(Schema.encodeSync(RunList)(Schema.decodeUnknownSync(RunList)(judgedOnly)), judgedOnly, 'unjudged is optional');
  assert.equal(Schema.decodeUnknownResult(RunList)({ ...page, kind: 'CardList' })._tag, 'Failure', 'the kind is `RunList`');
});

test('REFUSED: a run whose phase or wait is not among its words, or whose kind is not `Run`', () => {
  const run = Schema.decodeUnknownSync(Run)(judged);
  assert.ok(!(RUN_PHASES as readonly string[]).includes('paused'));
  const opened = { ...run, status: { ...run.status, phase: 'paused' } };
  assert.equal(Schema.decodeUnknownResult(Run)(opened)._tag, 'Failure', 'a phase is one of its words');
  assert.ok(!(WAIT_ON as readonly string[]).includes('nowhere'));
  const waiting = { ...run, status: { ...run.status, on: 'nowhere' } };
  assert.equal(Schema.decodeUnknownResult(Run)(waiting)._tag, 'Failure', 'a wait is one of its words');
  assert.equal(Schema.decodeUnknownResult(Run)({ ...run, kind: 'Step' })._tag, 'Failure', 'the kind is `Run`');
});

test("a step's gate decodes with its budgets and without them; REFUSED: budgets from neither a proposal nor an approval", () => {
  const run = Schema.decodeUnknownSync(Run)(judged);
  const step = run.status.steps[0];
  assert.ok(step);
  const gate = { awaiting: true, approval: null };
  const budgets = {
    from: 'proposed',
    steps: [
      {
        step: 'implement',
        usd: 60,
        said: '$60.00',
        why: 'p90 $19',
        workflow: 40,
        above: true,
        measured: { runs: 3, median: 12, p90: 19 },
        spent: 0,
      },
      { step: 'review', usd: 5, said: '$5.00', why: null, workflow: null, above: false, measured: null, spent: 0 },
    ],
    spent: { usd: 3, said: '$3.00' },
    rest: { usd: 2, uncapped: ['land'] },
    said: 'spent $3.00 of at most $63.00 under these caps',
  };
  const withGate = (g: unknown) => ({ ...run, status: { ...run.status, steps: [{ ...step, gate: g }, ...run.status.steps.slice(1)] } });
  assert.equal(Schema.decodeUnknownResult(Run)(withGate(gate))._tag, 'Success', 'a gate with no budgets');
  assert.equal(Schema.decodeUnknownResult(Run)(withGate({ ...gate, budgets }))._tag, 'Success', 'a gate with budgets');
  const past = { ...budgets, line: { usd: 50, said: 'at most $63.00 passes the cost line of $50.00' } };
  assert.deepEqual(Schema.decodeUnknownSync(Run)(withGate({ ...gate, budgets: past })).status.steps[0]?.gate?.budgets?.line, past.line);
  const lineless = withGate({ ...gate, budgets: { ...budgets, line: { said: 'no amount' } } });
  assert.equal(Schema.decodeUnknownResult(Run)(lineless)._tag, 'Failure', 'a line carries its amount');
  assert.ok(!(GATE_BUDGETS_FROM as readonly string[]).includes('guessed'));
  const guessed = withGate({ ...gate, budgets: { ...budgets, from: 'guessed' } });
  assert.equal(Schema.decodeUnknownResult(Run)(guessed)._tag, 'Failure', 'budgets come from one of their words');
});

test("the run's status holds its current state only: no timeline on it or on a step, and one a record still holds is dropped on the way out", () => {
  assert.equal('timeline' in RunStatus.fields, false, "the run's status has no timeline");
  assert.equal('timeline' in RunStepStatus.fields, false, "a step's status has no timeline");
  const run = judged as Run;
  const stray = { ...run, status: { ...run.status, timeline: { rounds: [], run: {}, slot: null } } };
  const encoded = Schema.encodeSync(Run)(Schema.decodeUnknownSync(Run)(stray));
  assert.equal('timeline' in encoded.status, false, 'a stray timeline is not served');
});

test("a run's timeline decodes as its own answer, each step by its name with its tries, and rides the record read", () => {
  const total = {
    loop: null,
    round: null,
    tasks: 1,
    inFlight: 0,
    queuedMs: 1000,
    ranMs: 299000,
    wallMs: 300000,
    queued: '1s',
    ran: '4m59s',
    wall: '5m',
    cost: { usd: 4.25, measured: 2, unmeasured: 0, said: '$4.25' },
  };
  const timeline = {
    rounds: [{ ...total, loop: 'review', round: 1 }],
    run: total,
    slot: { from: '2026-10-14T08:59:00.000Z', filedAt: '2026-10-14T09:00:00.000Z', ms: 60000, queued: '1m' },
    steps: [
      {
        name: 'build',
        tries: [
          {
            try: 1,
            round: 1,
            session: {
              taskId: 'r-1-build',
              at: 'ended',
              filedAt: '2026-10-14T09:00:00.000Z',
              spawnedAt: '2026-10-14T09:00:01.000Z',
              endedAt: '2026-10-14T09:05:00.000Z',
              attempts: 1,
              queuedMs: 1000,
              ranMs: 299000,
              queued: '1s',
              ran: '4m59s',
            },
            sessionOf: null,
            said: null,
            check: null,
            used: null,
            ran: { spawnedAt: '2026-10-14T09:00:01.000Z', endedAt: '2026-10-14T09:05:00.000Z', ms: 299000, said: '4m59s' },
            skills: null,
          },
        ],
      },
      { name: 'review', tries: [] },
    ],
  };
  assert.deepEqual(Schema.encodeSync(RunTimeline)(Schema.decodeUnknownSync(RunTimeline)(timeline)), timeline);
  assert.deepEqual(Schema.decodeUnknownSync(RunRecordRead)({ timeline }), { timeline }, 'a part of the record read');
});

test("a step's tries decode as a sub-resource of their own, the current one last", () => {
  const tries = {
    tries: [
      {
        try: 1,
        round: 1,
        cause: null,
        current: true,
        taskId: 'r-1-build',
        note: null,
        phase: 'running',
        reason: 'Running',
        on: null,
        via: null,
        message: 'running',
        attempts: { count: 1, latest: null },
        check: null,
        closeout: null,
        unreadable: null,
        answer: null,
        asked: { questions: 2, toDo: 1 },
      },
    ],
  };
  assert.deepEqual(Schema.encodeSync(StepTries)(Schema.decodeUnknownSync(StepTries)(tries)), tries);
});

test('a RunList asked by state carries each run state, frame part, its counts and asOf; a page without them still decodes', () => {
  const run = judged as Run;
  const framed = {
    ...run,
    status: {
      ...run.status,
      state: 'finished',
      wallMs: 60_000,
      clock: {
        wallMs: 60_000,
        sessionsMs: 30_000,
        checksMs: 10_000,
        personMs: 5_000,
        slotMs: 5_000,
        runsMs: 0,
        cardsMs: 0,
        restMs: 10_000,
      },
      stepCosts: [{ step: 'build', cost: null }],
      waitingSince: null,
      finishedAt: '2026-11-05T10:01:00.000Z',
      outcome: 'succeeded',
      workflowPage: { from: 'repo', workflow: 'quick', factory: 'acme', repo: '/code/app' },
    },
  };
  const page = {
    apiVersion: API_VERSION,
    kind: 'RunList',
    metadata: { remainingItemCount: 0, counts: { waiting: 1, inFlight: 2, onParts: 1, finished: 3 }, asOf: '2026-11-05T10:02:00.000Z' },
    items: [framed],
    unjudged: [{ name: 'r-3', namespace: 'default', error: 'its journal does not read', state: 'inFlight' }],
  };
  const decoded = Schema.decodeUnknownSync(RunList)(page);
  assert.equal(decoded.items[0]?.status.outcome, 'succeeded');
  assert.equal(decoded.metadata.counts?.finished, 3);
  assert.equal(decoded.unjudged?.[0]?.state, 'inFlight');
  assert.deepEqual(Schema.encodeSync(RunList)(decoded), page, 'encoded back equal');
  assert.throws(() => Schema.decodeUnknownSync(RunList)({ ...page, items: [{ ...framed, status: { ...framed.status, state: 'done' } }] }));
  assert.throws(() =>
    Schema.decodeUnknownSync(RunList)({ ...page, items: [{ ...framed, status: { ...framed.status, outcome: 'ended' } }] }),
  );
  const plain = { apiVersion: API_VERSION, kind: 'RunList', metadata: {}, items: [run] };
  assert.deepEqual(Schema.encodeSync(RunList)(Schema.decodeUnknownSync(RunList)(plain)), plain);
});

test("words said to a step's session say who said them where an agent did; REFUSED: an agent with no name", () => {
  const operator = { kind: 'agent', name: 'operator' } as const;
  assert.deepEqual(Schema.decodeUnknownSync(RunSay)({ text: 'Cut it.' }), { text: 'Cut it.' }, 'the person says no `from`');
  assert.deepEqual(Schema.decodeUnknownSync(RunSay)({ text: 'Cut it.', from: operator }).from, operator);
  assert.equal(Schema.decodeUnknownResult(RunSay)({ text: 'Cut it.', from: { kind: 'agent' } })._tag, 'Failure', 'an agent names itself');
  const framed = 'The agent operator writes, not the person: Cut it.';
  const said = { at: '2026-11-11T10:00:00.000Z', attempt: 1, text: framed, after: null, from: operator, words: 'Cut it.' };
  assert.deepEqual(Schema.encodeSync(RunSaid)(Schema.decodeUnknownSync(RunSaid)(said)), said, 'encoded back equal');
  const withSaid = (entry: unknown) => {
    const run = structuredClone(judged) as { status: { steps: { said: unknown[] }[] } };
    const step = run.status.steps[0];
    assert.ok(step);
    step.said = [entry];
    return run;
  };
  const decoded = Schema.decodeUnknownSync(Run)(withSaid(said));
  assert.deepEqual(decoded.status.steps[0]?.said[0]?.from, operator, "the step's status carries who said it");
  assert.equal(decoded.status.steps[0]?.said[0]?.words, 'Cut it.');
  assert.equal(Schema.decodeUnknownResult(Run)(withSaid({ ...said, from: { kind: 'agent' } }))._tag, 'Failure');
});

test('REFUSED: a step, a try and a run served with codes nothing makes together, as decoded and as encoded', () => {
  const run = Schema.decodeUnknownSync(Run)(judged);
  const step = run.status.steps[0];
  const planted = <T>(change: (r: typeof run) => T) => {
    const copy = structuredClone(run);
    change(copy);
    return copy;
  };
  const cases: Array<[string, unknown]> = [
    [
      'a step done in the phase of one at work',
      planted((r) => Object.assign(r.status.steps[0], { phase: 'running', reason: 'Succeeded' })),
    ],
    [
      'a step that waits and says on nothing',
      planted((r) => Object.assign(r.status.steps[0], { phase: 'pending', reason: 'Waiting', on: null })),
    ],
    ['a step that says what it waits on and is no wait', planted((r) => Object.assign(r.status.steps[0], { on: 'run' }))],
    [
      'a run that succeeded in the phase of one that waits',
      planted((r) => Object.assign(r.status, { phase: 'waiting', reason: 'Succeeded' })),
    ],
  ];
  assert.equal(step.on, null, 'the fixture step waits on nothing, so a planted `on` is the one change');
  for (const [what, bad] of cases) {
    assert.throws(() => Schema.decodeUnknownSync(Run)(bad), what);
    assert.throws(() => Schema.encodeUnknownSync(Run)(bad), `${what}, encoded`);
  }
});

test("a step's files keep the path from their step's folder, their sentence and their pair, on each kind of file, and one served without it still decodes", () => {
  const files = [
    {
      path: '/store/runs/r-1/artifacts/build/shot.png',
      relativePath: 'shot.png',
      name: 'shot.png',
      url: '/api/runs/r-1/steps/build/files/shot.png',
      kind: 'image',
      state: 'kept',
      size: 3,
      says: 'The title wraps.',
      before: { path: 'old.png', from: 'closeout', url: '/api/runs/r-1/steps/build/files/old.png' },
    },
    {
      path: '/store/runs/r-1/artifacts/build/old.png',
      relativePath: 'old.png',
      name: 'old.png',
      url: '/api/runs/r-1/steps/build/files/old.png',
      kind: 'image',
      state: 'kept',
      size: 3,
      before: { path: 'gone.png' },
      beforeOf: 'shot.png',
    },
    {
      path: '/store/runs/r-1/artifacts/build/notes.md',
      relativePath: 'notes.md',
      state: 'removed',
      name: 'notes.md',
      kind: 'text',
      size: null,
      says: 'What was tried.',
    },
    { path: '/store/runs/r-1/artifacts/build/sub', relativePath: 'sub', before: { path: 'gone.png' } },
    { path: '/tmp/elsewhere.png' },
  ];
  const run = structuredClone(judged) as { status: { steps: { files: unknown[] }[] } };
  run.status.steps[0].files = files;
  const decoded = Schema.decodeUnknownSync(Run)(run) as { status: { steps: { files: unknown[] }[] } };
  assert.deepEqual(decoded.status.steps[0].files, files);
  assert.deepEqual(Schema.encodeSync(Run)(Schema.decodeUnknownSync(Run)(run)), run);
});

test('a node that started several runs serves `sent.runs`, and a run started for a part serves `startedBy.part`; REFUSED: a run of it with no part', () => {
  const run = Schema.decodeUnknownSync(Run)(judged);
  const [first = {}] = run.status.steps;
  const at = '2026-11-29T10:00:00.000Z';
  const sent = { runs: [{ part: 'api', run: 'api-1a2b', at }] };
  const node = { ...run, status: { ...run.status, steps: [{ ...first, sent }] } };
  assert.deepEqual(Schema.encodeSync(Run)(Schema.decodeUnknownSync(Run)(node)).status.steps[0]?.sent, sent);
  const unnamed = { ...run, status: { ...run.status, steps: [{ ...first, sent: { runs: [{ run: 'api-1a2b', at }] } }] } };
  assert.equal(Schema.decodeUnknownResult(Run)(unnamed)._tag, 'Failure', 'each run of a node names its part');
  const part = { ...run, spec: { ...run.spec, startedBy: { run: 'cut-9z8y', node: 'parts', part: 'api' } } };
  assert.equal(Schema.decodeUnknownSync(Run)(part).spec.startedBy?.part, 'api');
  const plain = { ...run, spec: { ...run.spec, startedBy: { run: 'cut-9z8y', node: 'parts' } } };
  assert.equal(Schema.decodeUnknownSync(Run)(plain).spec.startedBy?.part, undefined);
});

test('a condition a check waits on decodes with the command that writes it by hand and without it; REFUSED: one offered for a reason not among its words', () => {
  const condition = {
    name: 'ci',
    try: 1,
    status: 'Unknown',
    message: 'queued',
    writtenAt: null,
    lastTransitionTime: null,
    reason: null,
    subject: null,
    link: null,
    unblock: null,
  };
  const check = (byHand?: object) => ({
    name: 'ci',
    command: 'condition: ci',
    started: null,
    ended: null,
    taskId: null,
    verdict: null,
    refused: null,
    unblock: null,
    oomKilled: null,
    condition: { ...condition, ...(byHand ? { byHand } : {}) },
  });
  const offer = { reason: 'Down', program: 'watcher', message: 'mend it', command: 'nemia condition r-1 build ci --status True' };
  const read = Schema.decodeUnknownSync(StepCheck);
  assert.equal(read(check()).condition?.byHand, undefined);
  assert.deepEqual(read(check(offer)).condition?.byHand, offer);
  assert.throws(() => read(check({ ...offer, reason: 'Late' })));
});

test('how far a join is, in words: the parts done, then those released, and no part where its split started none', () => {
  const said = [
    [{ done: 0, released: 0, of: 5 }, '0 of 5 done'],
    [{ done: 3, released: 0, of: 5 }, '3 of 5 done'],
    [{ done: 4, released: 1, of: 5 }, '4 of 5 done, 1 released'],
    [{ done: 0, released: 0, of: 0 }, 'no part'],
  ] as const;
  for (const [standing, words] of said) assert.equal(joinCountWords(standing), words);
});

test('a run at a join serves how far it is and each part by its run, at the step and at the run, and encodes back equal', () => {
  const run = judged as Run;
  const counted = { done: 1, released: 0, of: 3, words: '1 of 3 done' };
  const parts = [
    { part: 'api', run: 'r-api', standing: 'succeeded', state: 'finished', needs: null, needsYou: false, on: null },
    { part: 'web', run: 'r-web', standing: 'waiting', state: 'waiting', needs: 'approve plan', needsYou: true, on: 'condition' },
    {
      part: 'cli',
      run: 'r-cli',
      standing: 'cancelled',
      state: 'finished',
      needs: null,
      needsYou: true,
      on: null,
      blocker: { reason: 'RunCancelled', message: 'r-cli was cancelled.', remedies: [], pressable: true },
    },
  ];
  const [first, ...rest] = run.status.steps;
  const joined = {
    ...run,
    status: {
      ...run.status,
      joining: { step: 'gather', ...counted, stopped: ['r-cli'], asking: ['r-web'] },
      steps: [{ ...first, join: { split: 'ship', ...counted, parts, passedAt: null } }, ...rest],
    },
  };
  assert.deepEqual(Schema.encodeSync(Run)(Schema.decodeUnknownSync(Run)(joined)), joined);
  const unsaid = { ...joined.status, joining: { ...joined.status.joining, asking: 'r-web' } };
  assert.throws(() => Schema.decodeUnknownSync(Run)({ ...joined, status: unsaid }));
});

test("a step's route is one of its three kinds, each with its own fields; another kind, or a taken route with nobody named, is refused", () => {
  const read = Schema.decodeUnknownSync(StepRoute);
  for (const route of [
    { kind: 'took', route: 'web', by: 'table' },
    { kind: 'proposes', route: 'web', by: 'person' },
    { kind: 'skipped', condition: 'triage', route: 'web' },
  ])
    assert.deepEqual(read(route), route);
  for (const route of [
    { kind: 'sent', route: 'web', by: 'table' },
    { kind: 'took', route: 'web' },
    { kind: 'took', route: 'web', by: 'agent' },
  ])
    assert.throws(() => read(route), JSON.stringify(route));
});
