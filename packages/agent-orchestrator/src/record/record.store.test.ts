/**
 * What the store reads back, read against what the tick and the verbs write: a run record, a person's asks and markers. A record that does
 * not read as a run is refused by `runRecord` with its fix and left out of `listRuns`; an ask a verb would not write is not honoured, and
 * says why in the verb's words; a marker that does not read still holds its run. Every shape a former `nemia` wrote reads as it did.
 */
import { runsDir } from '../store-files/paths.store.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scratch } from 'test-kit/scratch';
import * as store from './record.store.ts';
import { routeAsk } from '../route/index.ts';
import { refusedFor } from '../../test/assessed.ts';
import {
  dropRun,
  keepSteps,
  listRuns,
  markCancelled,
  plantAsk,
  plantMarker,
  plantRun,
  rewriteRun,
  runRecord,
  runText,
  stepsOfRecord,
} from '../../testing.ts';

const ROOT = scratch('wf-record-read-');
/** A person's route for a condition's try, planted where `nemia route` writes it. */
const plantRoute = (id: string, step: string, n: number, text: string) => plantAsk(ROOT, id, routeAsk(step, n), text);
const { UnreadableRecord, acceptanceIn, approvalIn, askIn, roundAskIn } = store;

fs.mkdirSync(runsDir(ROOT), { recursive: true });

/** The steps a record here freezes unless it is given its own: an implement, then a review. */
const twoSteps = () => [
  { name: 'implement', kind: 'step' as const, after: [], body: 'do it', harness: 'claude' },
  { name: 'review', kind: 'step' as const, after: ['implement'], body: 'read it', harness: 'claude' },
];

/** A repository run's record as the tick writes one today, its `steps` kept in the frozen store and named by their digest. */
const aRecord = (id: string, steps: readonly unknown[] = twoSteps()) =>
  ({
    id,
    repo: '/repo',
    workspace: '/repo',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'add a flag',
    workflowDir: '/repo/workflows/dev',
    stepsFiles: keepSteps(ROOT, steps),
    steps: { implement: { taskId: `${id}-implement`, workspace: '/w/implement', branch: `wf/${id}/implement` }, review: { taskId: null } },
    createdAt: '2026-09-01T00:00:00.000Z',
  }) satisfies Record<string, unknown>;

const put = (id: string, record: unknown) => plantRun(ROOT, id, typeof record === 'string' ? record : JSON.stringify(record, null, 2));

/** That `runRecord` refuses `id` as an `UnreadableRecord` of exit 2 naming the run, its first cause `reason` on `field` where given. */
const refusedAsUnreadable = (id: string, reason: string, field?: string) => {
  try {
    runRecord(ROOT, id);
  } catch (err) {
    assert.ok(err instanceof UnreadableRecord, `refused as unreadable, not ${String(err)}`);
    refusedFor('Invalid', reason, { kind: 'Run', name: id })(err);
    assert.equal(err.details?.causes?.[0]?.field, field);
    return;
  }
  assert.fail(`run ${id} read`);
};

/** A frozen step with the agent it names, as the parser resolves one. */
const agentStep = {
  name: 'review',
  kind: 'step' as const,
  after: ['implement'],
  produces: 'review',
  body: 'read it',
  harness: 'claude',
  tools: ['Read'],
  retries: 2,
  gate: true,
  output: {
    file: 'review.json',
    schema: { type: 'object', properties: { verdict: { type: 'string' } }, required: ['verdict'], additionalProperties: false },
  },
  agent: { name: 'reviewer', keys: ['gate'], body: 'You review.', given: { gate: 'true' }, skills: ['look'], harnessPrompt: 'keep' },
};

/** A record whose review is `agentStep`. */
const withAgent = (id: string) => aRecord(id, [twoSteps()[0] ?? {}, agentStep]);

/** A record with one try on `implement` whose cause is `cause`, or none. */
const withTry = (id: string, cause?: string) => {
  const record = aRecord(id);
  (record.steps as Record<string, Record<string, unknown>>).implement.tries = [{ taskId: `${id}-implement`, ...(cause ? { cause } : {}) }];
  return record satisfies Record<string, unknown>;
};

const { repo: _r, baseRef: _b, branch: _br, isolate: _i, ...folderRun } = aRecord('r-place');

/** Each record a person's edit or a torn write leaves, and the cause `runRecord` refuses it with: its reason, and the
 * record's key it is about. */
const REFUSED: ReadonlyArray<[row: string, id: string, record: unknown, reason: string, field?: string]> = [
  ['no `id`', 'r-noid', (({ id: _, ...rest }) => rest)(aRecord('r-noid')), 'FieldValueRequired', 'id'],
  [
    'a step record with no task',
    'r-notask',
    { ...aRecord('r-notask'), steps: { implement: {}, review: { taskId: null } } },
    'FieldValueRequired',
    'steps.implement.taskId',
  ],
  [
    'a folder run with no place kind it knows',
    'r-place',
    { ...folderRun, id: 'r-place', place: { kind: 'shelf' } },
    'FieldValueInvalid',
    'place.kind',
  ],
  ['a `factory` that is no name', 'r-factory', { ...aRecord('r-factory'), factory: 42 }, 'FieldValueInvalid', 'factory'],
  ['a `placeSkill` that is no skill', 'r-misplaced', { ...aRecord('r-misplaced'), placeSkill: 'git' }, 'FieldValueInvalid', 'placeSkill'],
  ['a try with no cause', 'r-nocause', withTry('r-nocause'), 'FieldValueRequired', 'steps.implement.tries.0.cause'],
  [
    'a try whose cause is no word nemia writes',
    'r-later',
    withTry('r-later', 'later'),
    'FieldValueInvalid',
    'steps.implement.tries.0.cause',
  ],
  ['no JSON', 'r-half', '{"id": "r-half", "repo"', 'FieldValueInvalid'],
  ['no object', 'r-list', '[]', 'FieldValueInvalid'],
];

describe('a record the tick did not write is refused by `runRecord` at its key, exit 2, naming the run, and left out of `listRuns`', () => {
  for (const [row, id, record, reason, field] of REFUSED)
    test(row, () => {
      put(id, record);
      refusedAsUnreadable(id, reason, field);
    });
  test('a run id with no record is told to try `nemia get runs`, not called unreadable', () => {
    assert.throws(
      () => runRecord(ROOT, 'r-nobody'),
      (err: Error) => !(err instanceof UnreadableRecord) && refusedFor('NotFound', undefined, { kind: 'Run', name: 'r-nobody' })(err),
    );
  });
  test('the step with every key right reads as it was frozen; a record with no `factory` is in the default one', () => {
    put('r-agent', withAgent('r-agent'));
    assert.deepEqual(stepsOfRecord(ROOT, 'r-agent')[1], agentStep, 'read as it was frozen');
    put('r-nofactory', aRecord('r-nofactory'));
    assert.equal('factory' in runRecord(ROOT, 'r-nofactory'), false);
    put('r-other', { ...aRecord('r-other'), factory: 'acme' });
    assert.equal(runRecord(ROOT, 'r-other').factory, 'acme');
  });
  test('a run frozen with a step that worked in the repository checkout (`workspace: base`, retired) still reads', () => {
    put('r-retired', aRecord('r-retired', [{ ...twoSteps()[0], workspace: 'base' }, ...twoSteps().slice(1)]));
    assert.equal(runRecord(ROOT, 'r-retired').id, 'r-retired');
    dropRun(ROOT, 'r-retired');
  });
  test('`listRuns` leaves out each record refused above, says each with its fix, and lists every other run', () => {
    const said: string[] = [];
    const listed = listRuns(ROOT, (line) => said.push(line)).map((r) => r.id);
    assert.ok(
      ['r-agent', 'r-nofactory', 'r-other'].every((id) => listed.includes(id)),
      listed.join(', '),
    );
    for (const [, id] of REFUSED) {
      assert.ok(!listed.includes(id), `${id} left out`);
      assert.ok(
        said.some((l) => l.startsWith(`left out: run ${id}: its record, `)),
        `${id} said: ${said.join('\n')}`,
      );
      dropRun(ROOT, id);
    }
  });
});

test("what the tick does not name survives a read and a rewrite: a key on the record and on a frozen step, and a git record's `placeSkill`", () => {
  put('r-newer', { ...aRecord('r-newer', [{ ...twoSteps()[0], aNewStepKey: 3 }, ...twoSteps().slice(1)]), fromANewerWf: { kept: true } });
  assert.ok(rewriteRun(ROOT, runRecord(ROOT, 'r-newer')));
  const written = JSON.parse(runText(ROOT, 'r-newer') ?? '') as Record<string, unknown>;
  assert.deepEqual(written.fromANewerWf, { kept: true });
  assert.equal(Reflect.get(stepsOfRecord(ROOT, 'r-newer')[0] ?? {}, 'aNewStepKey'), 3);

  const placeSkill = { skill: 'git', version: 'abc123def456' };
  put('r-placed', { ...aRecord('r-placed'), placeSkill });
  const run = runRecord(ROOT, 'r-placed');
  assert.deepEqual(run.placeSkill, placeSkill);
  assert.ok(rewriteRun(ROOT, run));
  assert.deepEqual((JSON.parse(runText(ROOT, 'r-placed') ?? '') as Record<string, unknown>).placeSkill, placeSkill);
  put('r-unplaced', { ...aRecord('r-unplaced'), fromAnOlderWf: 1 });
  const older = runRecord(ROOT, 'r-unplaced');
  assert.equal('placeSkill' in older, false, 'one with none reads as before');
  assert.equal((older as unknown as Record<string, unknown>).fromAnOlderWf, 1);
});

test("a person's route is read onto its condition's record for the try it names, wins over the record's, and is never written into it", () => {
  const record = aRecord('r-routed');
  (record.steps as Record<string, unknown>).review = { taskId: null, route: { route: 'web', try: 1, by: 'table' } };
  put('r-routed', record);
  plantRoute('r-routed', 'review', 1, JSON.stringify({ route: 'docs', at: '2026-09-01T00:00:00.000Z' }));
  plantRoute('r-routed', 'review', 2, JSON.stringify({ route: 'backend', at: '2026-09-01T00:00:00.000Z' }));
  const run = runRecord(ROOT, 'r-routed');
  assert.deepEqual(run.steps.review?.route, { route: 'docs', try: 1, by: 'person' }, 'the try it is on; a later try is not read');
  assert.ok(rewriteRun(ROOT, run));
  const written = JSON.parse(runText(ROOT, 'r-routed') ?? '') as { steps: Record<string, { route?: unknown }> };
  assert.equal(written.steps.review?.route, undefined, "the person's route is their file's, never the record's");
  put('r-unrouted', aRecord('r-unrouted'));
  plantRoute('r-unrouted', 'review', 1, JSON.stringify({ at: '2026-09-01T00:00:00.000Z' }));
  assert.equal(runRecord(ROOT, 'r-unrouted').steps.review?.route, undefined, 'a file naming no route routes nothing');
});

test('a marker that does not read still holds its run: a prune marker is pruned, a hold holds, whatever their fields say', () => {
  put('r-marked', aRecord('r-marked'));
  plantMarker(
    ROOT,
    'r-marked',
    'pruned',
    JSON.stringify({
      at: 7,
      worktrees: [
        { path: '/w', bytes: 'lots' },
        { path: '/v', bytes: 2 },
      ],
      artifacts: {},
    }),
  );
  plantMarker(ROOT, 'r-marked', 'hold', 'not json');
  const run = runRecord(ROOT, 'r-marked');
  assert.deepEqual(run.pruned, { at: '', worktrees: [{ path: '/v', bytes: 2 }], artifacts: { at: '', bytes: 0 } });
  assert.deepEqual(run.hold, { at: '', until: [] });
});

/** An ask's text with `body`, as a person might have written it by hand; `name` says which row it is. */
const ask = (_name: string, body: unknown) => (typeof body === 'string' ? body : JSON.stringify(body));

const AT = '2026-09-01T00:00:00.000Z';

describe("an ask a verb would not write is refused in that verb's words, reason by reason; one it writes, or one a former nemia wrote, reads", () => {
  test('an approval, as `nemia approve` writes it', () => {
    assert.equal(approvalIn(ask('a1', { message: 'go' }), 'plan', 1), 'it says no time it was given');
    assert.equal(approvalIn(ask('a2', { at: 'tuesday' }), 'plan', 1), 'it says no time it was given');
    assert.equal(approvalIn(ask('a3', { at: AT, message: 7 }), 'plan', 1), 'its message is not text');
    assert.equal(approvalIn(ask('a4', { at: AT, message: '  ' }), 'plan', 1), 'its message is empty');
    assert.equal(approvalIn(ask('a5', [AT]), 'plan', 1), 'it is not an approval nemia approve wrote');
    assert.ok(String(approvalIn(ask('a6', '{'), 'plan', 1)).startsWith('unreadable ('));
    assert.deepEqual(approvalIn(ask('a7', { at: AT }), 'plan', 1), { step: 'plan', try: 1, at: AT });
    assert.deepEqual(approvalIn(ask('a9', { at: AT, budgets: { implement: 60, review: 2.5 } }), 'plan', 1), {
      step: 'plan',
      try: 1,
      at: AT,
      budgets: { implement: 60, review: 2.5 },
    });
    for (const [i, budgets] of [{ implement: 'x' }, { implement: 0 }, [60]].entries()) {
      const why = approvalIn(ask(`a10-${i}`, { at: AT, budgets }), 'plan', 1);
      assert.ok(typeof why === 'string' && why.includes('budgets'), JSON.stringify(why));
    }
    const measured = { implement: { runs: 3, median: 6, p90: 11 } };
    assert.deepEqual(approvalIn(ask('a14', { at: AT, budgets: { implement: 60 }, measured }), 'plan', 1), {
      step: 'plan',
      try: 1,
      at: AT,
      budgets: { implement: 60 },
      measured,
    });
    const notNumbers = approvalIn(ask('a15', { at: AT, measured: { implement: { runs: 3, median: 'x', p90: 11 } } }), 'plan', 1);
    assert.ok(typeof notNumbers === 'string' && notNumbers.includes('measured'), JSON.stringify(notNumbers));
    const answers = [
      { question: 'Which?', chose: ['a'], own: 'And b.' },
      { question: 'Why?', chose: [], none: true },
    ];
    const answered = { at: AT, message: 'Chose: a', answers, note: 'go' };
    assert.deepEqual(approvalIn(ask('a11', answered), 'plan', 1), { step: 'plan', try: 1, ...answered });
    const inWords = { at: AT, message: 'Which? Chose: a' };
    assert.deepEqual(approvalIn(ask('a12', inWords), 'plan', 1), { step: 'plan', try: 1, ...inWords });
    for (const [key, held] of [
      ['answers', 'a'],
      ['answers', [{ question: 'Which?' }]],
      ['note', ' '],
    ] as const) {
      const why = approvalIn(ask('a13', { at: AT, [key]: held }), 'plan', 1);
      assert.ok(typeof why === 'string' && why.includes(key), JSON.stringify(why));
    }
    assert.deepEqual(approvalIn(ask('a8', { at: AT, message: 'go', by: 'a newer wf' }), 'plan', 2), {
      step: 'plan',
      try: 2,
      at: AT,
      message: 'go',
    });
  });
  test('an acceptance, with words of why the work is good enough', () => {
    assert.equal(acceptanceIn(ask('c1', { message: 'fine' }), 'implement', 3), 'it says no time it was given');
    assert.equal(
      acceptanceIn(ask('c2', { at: AT }), 'implement', 3),
      'it says nothing of why the work is good enough with its findings open',
    );
    assert.match(String(acceptanceIn(ask('c3', { at: AT, message: ' ' }), 'implement', 3)), /^its message is empty, /);
    assert.equal(acceptanceIn(ask('c5', 'null'), 'implement', 3), 'it is not an acceptance nemia approve wrote');
    assert.deepEqual(acceptanceIn(ask('c4', { at: AT, message: 'fine' }), 'implement', 3), {
      step: 'implement',
      try: 3,
      at: AT,
      message: 'fine',
    });
  });
  test('a round ask, its budget dollars above zero', () => {
    assert.equal(roundAskIn(ask('r1', { at: AT, budget: 0 }), 'implement', 4), 'its budget is not an amount of dollars above zero');
    assert.equal(roundAskIn(ask('r2', { at: AT, budget: '5' }), 'implement', 4), 'its budget is not an amount of dollars above zero');
    assert.equal(roundAskIn(ask('r3', 'null'), 'implement', 4), 'it is not an ask nemia retry --round wrote');
    assert.deepEqual(roundAskIn(ask('r4', {}), 'implement', 4), { step: 'implement', round: 4, at: '' });
    assert.deepEqual(roundAskIn(ask('r5', { at: 12, budget: 2.5 }), 'implement', 4), { step: 'implement', round: 4, budget: 2.5, at: '' });
  });
  test('a retry ask, held to `nemia retry`’s word; the former `nudge` read as `continue`', () => {
    const said = (body: unknown) => askIn(ask('t', body), 'implement', 2) satisfies unknown;
    assert.equal(said({ mode: 'again' }), 'it asks for no mode nemia retry knows ("again")');
    assert.equal(said({}), 'it asks for no mode nemia retry knows (undefined)');
    assert.equal(said({ mode: 'fresh', model: '' }), 'its model is not a name');
    assert.equal(said({ mode: 'continue', message: ['go'] }), 'its message is not text');
    assert.equal(said({ mode: 'continue', message: '\n' }), 'its message is empty');
    assert.equal(said({ mode: 'continue', budget: -1 }), 'its budget is not an amount of dollars above zero');
    assert.match(String(said({ mode: 'recheck', message: 'look' })), /^it carries a message and asks for a recheck, /);

    assert.equal(said({ mode: 'recheck', budget: 3 }), 'it carries a budget and asks for a recheck, which files no session to spend it');
    assert.deepEqual(said({ mode: 'fresh', at: AT }), { step: 'implement', try: 2, mode: 'fresh', at: AT });
    assert.deepEqual(
      said({ mode: 'nudge', at: AT }),
      { step: 'implement', try: 2, mode: 'continue', at: AT },
      'the former `nudge` reads as `continue`',
    );
    assert.deepEqual(said({ mode: 'continue', model: 'haiku', message: 'go on', budget: 4, at: AT }), {
      step: 'implement',
      try: 2,
      mode: 'continue',
      model: 'haiku',
      message: 'go on',
      budget: 4,
      at: AT,
    });
  });
});

describe('who acted reads off each file a person writes where it says, and a file written before actors were said reads with none', () => {
  const person = { kind: 'user', user: 'owner', token: 'laptop' } as const;
  const operator = { kind: 'user', user: 'operator', token: 'ops' } as const;
  test('an approval, an acceptance, a retry and a round each read with the actor their file names, and with none where it names none', () => {
    assert.deepEqual(approvalIn(ask('by-a1', { at: AT, actor: person }), 'plan', 1), { step: 'plan', try: 1, at: AT, actor: person });
    assert.deepEqual(approvalIn(ask('by-a2', { at: AT }), 'plan', 1), { step: 'plan', try: 1, at: AT });
    assert.deepEqual(acceptanceIn(ask('by-c1', { at: AT, message: 'fine', actor: operator }), 'review', 2), {
      step: 'review',
      try: 2,
      at: AT,
      message: 'fine',
      actor: operator,
    });
    assert.deepEqual(askIn(ask('by-r1', { mode: 'continue', at: AT, actor: operator }), 'plan', 2), {
      step: 'plan',
      try: 2,
      mode: 'continue',
      at: AT,
      actor: operator,
    });
    assert.deepEqual(roundAskIn(ask('by-o1', { at: AT, actor: person }), 'review', 3), {
      step: 'review',
      round: 3,
      at: AT,
      actor: person,
    });
  });
  test('a kept answer of files reads with a field it does not name, as an older release reads `decided`, and with none where none was said', () => {
    const given = { try: 1, at: AT, base: 'b1', head: 'h1', files: [] };
    const newer = { ...given, fromANewerRelease: { how: 'relayed', of: 'ann' } };
    const read = (name: string, filesAnswer: object) => {
      const record = aRecord(name);
      put(name, { ...record, steps: { ...record.steps, implement: { ...record.steps.implement, filesAnswered: [filesAnswer] } } });
      return runRecord(ROOT, name).steps.implement?.filesAnswered?.[0];
    };
    const without = read('r-answer-older', given);
    assert.ok(without, 'a record written before decisions were kept');
    assert.equal(without.decided, undefined);
    assert.equal(read('r-answer-newer', newer)?.at, AT);
    assert.deepEqual(read('r-answer-said', { ...given, decided: { how: 'relayed', of: 'ann' } })?.decided, { how: 'relayed', of: 'ann' });
  });
  test('an actor that does not read as one is left out, and the ask it rides on still reads', () => {
    assert.deepEqual(approvalIn(ask('by-a3', { at: AT, actor: { kind: 'robot' } }), 'plan', 1), { step: 'plan', try: 1, at: AT });
    assert.deepEqual(askIn(ask('by-r2', { mode: 'fresh', at: AT, actor: 'ann' }), 'plan', 2), {
      step: 'plan',
      try: 2,
      mode: 'fresh',
      at: AT,
    });
  });
  test('a hold reads its actor beside its `by`; a hold file written before actors reads with none', () => {
    put('r-held-by', aRecord('r-held-by'));
    plantMarker(ROOT, 'r-held-by', 'hold', JSON.stringify({ at: AT, until: [], by: 'ann', actor: person }));
    assert.deepEqual(runRecord(ROOT, 'r-held-by').hold, { at: AT, until: [], by: 'ann', actor: person });
    plantMarker(ROOT, 'r-held-by', 'hold', JSON.stringify({ at: AT, until: [], by: 'ann' }));
    assert.deepEqual(runRecord(ROOT, 'r-held-by').hold, { at: AT, until: [], by: 'ann' });
  });
  test('a release reads its time and actor beside the record, and a run with none reads none', () => {
    put('r-freed', aRecord('r-freed'));
    assert.equal('released' in runRecord(ROOT, 'r-freed'), false);
    plantMarker(ROOT, 'r-freed', 'released', JSON.stringify({ at: AT, actor: person }));
    assert.deepEqual(runRecord(ROOT, 'r-freed').released, { at: AT, actor: person });
  });
  test('a cancellation reads its time from the plain text a former nemia wrote, and its time and actor from the JSON one writes now', () => {
    put('r-called', aRecord('r-called'));
    plantMarker(ROOT, 'r-called', 'cancelled', `${AT}\n`);
    const old = runRecord(ROOT, 'r-called');
    assert.deepEqual([old.cancelledAt, 'cancelledBy' in old], [AT, false]);
    plantMarker(ROOT, 'r-called', 'cancelled', JSON.stringify({ at: AT, actor: operator }));
    const now = runRecord(ROOT, 'r-called');
    assert.deepEqual([now.cancelledAt, now.cancelledBy], [AT, operator]);
  });
  test('a cancellation written with an actor keeps the first: a second neither moves its time nor its actor', () => {
    put('r-called-twice', aRecord('r-called-twice'));
    const first = markCancelled(ROOT, 'r-called-twice', person);
    assert.equal(markCancelled(ROOT, 'r-called-twice', operator), first);
    assert.deepEqual(runRecord(ROOT, 'r-called-twice').cancelledBy, person);
  });
});
