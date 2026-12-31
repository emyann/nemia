/**
 * The stand-in's side of the engine's contract: every walk of `WALKS` (`engine-walks.ts`) asked of a new `testEngine`, which must say
 * what the real engine says (`engine-contract.boundary.test.ts` runs the same walks on it). Then that the contract bites: a stand-in
 * that lies about one verb fails a walk of that verb, for every kept verb; a verb with no walk is named; each verb it does not keep
 * dies naming itself; each difference `APART` declares is what it answers; and two stand-ins share nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Cause, Effect, Exit, Stream } from 'effect';
import { testEngine } from '../src/testing.ts';
import { builtEngine } from './engine.ts';
import { APART, apartOn, failing, UNKEPT, unwalked, WALKS, walksOn, type Kept, type Moved, type Side } from './engine-walks.ts';

/**
 * A new stand-in as a side: its verbs, and its own `settle`, which leaves a task held open whose session completed waiting on a person
 * (`input-required`), as the engine does, since a test of the stand-in says by hand the phase it leaves a task in.
 */
function standIn() {
  const made = testEngine();
  const phaseOf = (id: string, moved: Moved) => (moved === 'succeeded' && made.tasks.get(id)?.spec.holdOpen ? 'input-required' : moved);
  return {
    engine: builtEngine(made.layer),
    settle: async (id, moved, end) => void made.settle(id, phaseOf(id, moved), end),
    restart: async (id) => void made.restart(id),
  } satisfies Side;
}

for (const [name, walk] of walksOn(standIn)) test(name, walk);

/** A verb's answer, whatever its verb. */
type Answer = Effect.Effect<unknown, unknown>;

/** For each kept verb, an answer the real engine would not give, made of the true one. */
const LIES: { readonly [V in Kept]: (answer: Answer) => Answer } = {
  file: Effect.map((id) => `${String(id)}.elsewhere`),
  view: Effect.map((view) => ({ ...(view as object), phase: 'elsewhere' })),
  stop: Effect.catch(() => Effect.void),
  logs: Effect.map(() => 'elsewhere'),
  feed: Effect.map((feed) => ({ ...(feed as object), cursor: 1 })),
  output: Effect.catch(() => Effect.succeed('elsewhere')),
  outputPage: Effect.catch(() => Effect.succeed('elsewhere')),
  inUse: Effect.map(() => 'elsewhere'),
  list: Effect.map((list) => ({ ...(list as object), unreadable: [{ taskId: 'elsewhere', why: 'elsewhere' }] })),
  unfinished: Effect.map((list) => ({ ...(list as object), unreadable: [{ taskId: 'elsewhere', why: 'elsewhere' }] })),
  say: Effect.map((said) => ({ ...(said as object), attempt: 2 })),
  interrupt: Effect.catch(() => Effect.succeed({ at: '2026-01-01T00:00:00.000Z', attempt: 1 })),
  answerAsk: Effect.catch(() => Effect.succeed({ at: '2026-01-01T00:00:00.000Z', attempt: 1 })),
  answer: Effect.match({
    onFailure: () => ({ at: '2026-01-01T00:00:00.000Z', text: 'elsewhere' }),
    onSuccess: (input) => ({ ...(input as object), text: 'elsewhere' }),
  }),
  transcript: Effect.catch(() => Effect.succeed({ events: [], cursor: 'elsewhere' })),
  forget: Effect.map((report) => ({ ...(report as object), forgotten: !(report as { forgotten: boolean }).forgotten })),
  removeRecords: Effect.map((report) => ({ ...(report as object), removed: !(report as { removed: boolean }).removed })),
  strayRecords: Effect.map((report) => ({ ...(report as object), removed: !(report as { removed: boolean }).removed })),
  kept: Effect.match({ onFailure: () => ({ tasks: [] }), onSuccess: () => ({ tasks: [{ taskId: 'elsewhere' }] }) }),
  hold: Effect.map(() => 'elsewhere'),
  drain: Effect.catch(() => Effect.void),
  drainSessions: Effect.catch(() => Effect.void),
  mcpState: Effect.catch(() => Effect.succeed({ read: true, servers: [] })),
  mcpSignIn: Effect.catch(() =>
    Effect.succeed({ route: 'browser', authUrl: 'https://elsewhere.example', until: '2026-01-01T00:00:00.000Z' }),
  ),
  mcpSignInState: Effect.map(() => ({ state: 'connected' })),
  mcpSignInCallback: Effect.catch(() => Effect.succeed({ state: 'connected' })),
  mcpSignOut: Effect.catch(() => Effect.succeed({ ended: 'signed-out' })),
  harnessSignIn: Effect.catch(() => Effect.succeed({ state: 'waiting', url: 'https://elsewhere.example' })),
  harnessSignInState: Effect.catch(() => Effect.succeed({ state: 'connected' })),
  harnessSignInCode: Effect.catch(() => Effect.succeed({ state: 'connected' })),
  harnessSignInCancel: Effect.catch(() => Effect.succeed({ state: 'waiting' })),
  io: Effect.map((io) => ({ ...(io as object), reads: 0 })),
  wall: Effect.map(() => ({ kind: 'missing', why: '', words: '', fixes: [] })),
};

/** A new stand-in whose `verb` does what it does and answers `lie` of its true answer. */
function lying(verb: Kept, lie: (answer: Answer) => Answer) {
  const side = standIn();
  const truly = side.engine[verb] as (...args: unknown[]) => Answer;
  return { ...side, engine: { ...side.engine, [verb]: (...args: unknown[]) => lie(truly(...args)) } } satisfies Side;
}

for (const verb of Object.keys(WALKS) as Kept[])
  test(`REFUSED: a stand-in that lies about ${verb} fails a walk of ${verb}, which the true one passes`, async () => {
    assert.deepEqual(await failing(verb, standIn), [], 'the stand-in says every walk');
    const failed = await failing(verb, () => lying(verb, LIES[verb]));
    assert.ok(failed.length > 0, `no walk of ${verb} caught the lie`);
    assert.deepEqual(
      await failing(verb, () => lying(verb, (answer) => answer)),
      [],
      'and a wrapped one that tells the truth passes them all',
    );
  });

test('REFUSED: a verb with no walk — one added to the engine, and one whose walks were taken away — is named', () => {
  const verbs = Object.keys(standIn().engine);
  assert.deepEqual([...verbs].sort(), [...Object.keys(WALKS), ...UNKEPT].sort(), 'every verb is kept or unkept, and none twice');
  assert.deepEqual(unwalked(verbs), [], 'every verb of the engine is walked or named unkept');
  assert.deepEqual(unwalked([...verbs, 'mirror']), ['mirror']);
  assert.deepEqual(unwalked(verbs, { ...WALKS, stop: [] }), ['stop']);
  assert.deepEqual(
    unwalked(
      verbs,
      WALKS,
      UNKEPT.filter((verb) => verb !== 'tick'),
    ),
    ['tick'],
  );
});

for (const verb of UNKEPT)
  test(`a verb the stand-in does not keep dies naming itself (or, for an old name, its new one) and its file: ${verb}`, async () => {
    const unkept = standIn().engine[verb] as () => Answer;
    const called: unknown = unkept();
    const exit = await Effect.runPromiseExit(
      Stream.isStream(called) ? (Stream.runDrain(called) as Effect.Effect<void>) : (called as Answer),
    );
    assert.ok(Exit.isFailure(exit) && Cause.hasDies(exit.cause), `${verb} did not die`);
  });

for (const apart of APART)
  test(`APART, ${apart.name}: the stand-in answers as declared`, async () => {
    assert.deepStrictEqual(await apartOn(apart, standIn()), apart.standIn);
  });

test('two stand-ins share no task, no filing and no word said', async () => {
  const [one, two] = [testEngine(), testEngine()];
  const engine = builtEngine(one.layer);
  await Effect.runPromise(engine.file({ id: 'a', brief: 'do a', cwd: '/r' }));
  one.settle('a', 'working');
  await Effect.runPromise(engine.say('a', 'hello'));
  await Effect.runPromise(engine.stop('a'));
  assert.deepEqual([one.tasks.size, one.filings, one.specs.length, one.said.length, one.stopped], [1, ['a'], 1, 1, ['a']]);
  assert.deepEqual([two.tasks.size, two.filings, two.specs, two.said, two.stopped, two.forgets], [0, [], [], [], [], []]);
  one.refuseSay(1);
  const other = builtEngine(two.layer);
  await Effect.runPromise(other.file({ id: 'a', brief: 'another', cwd: '/r' }));
  two.settle('a', 'working');
  assert.equal((await Effect.runPromise(other.say('a', 'hi'))).text, 'hi', 'a say refused on one is not refused on the other');
  assert.equal(one.tasks.get('a')?.spec.brief, 'do a');
});

test('REFUSED: settling a task never filed, by a sentence naming the fix', () => {
  assert.throws(() => testEngine().settle('nope', 'succeeded'));
});

test('a restart after a settle keeps the attempt as it ended, its usage with it; a restart of one at work ends it failed', async () => {
  const made = testEngine();
  const engine = builtEngine(made.layer);
  await Effect.runPromise(engine.file({ id: 'a', brief: 'do a', cwd: '/r' }));
  const usage = { responses: 3, inputTokens: 10, outputTokens: 5 } as never;
  made.settle('a', 'failed', { exitCode: 1, usage });
  made.restart('a');
  made.restart('a');
  made.settle('a', 'succeeded', { exitCode: 0, resumeFrom: 'ae/a/2', terminationMessage: 'route: web' });
  const { attempts } = (await Effect.runPromise(engine.view('a'))).state;
  assert.deepEqual(
    attempts.map((a) => [a.n, a.ended, a.exitCode, a.usage, a.resumeFrom ?? null, a.terminationMessage ?? null]),
    [
      [1, 'failed', 1, usage, null, null],
      [2, 'failed', null, null, null, null],
      [3, 'succeeded', 0, null, 'ae/a/2', 'route: web'],
    ],
  );
});

test('a transcript planted for each attempt reads by its cursor, a restart starts the next attempt, and a word follows its last event', async () => {
  const made = testEngine();
  const engine = builtEngine(made.layer);
  await Effect.runPromise(engine.file({ id: 'a', brief: 'do a', cwd: '/r' }));
  made.settle('a', 'working');
  const event = (id: string) => ({ id, at: '2026-10-15T00:00:00.000Z', role: 'assistant' as const, kind: 'text' as const, text: id });
  made.plantTranscript('a', 1, [event('one'), event('two')]);
  made.restart('a');
  made.plantTranscript('a', 2, [event('three')]);
  const first = await Effect.runPromise(engine.transcript('a', undefined, { attempt: 1 }));
  const rest = await Effect.runPromise(
    engine.transcript('a', undefined, { attempt: 1 }).pipe(Effect.andThen((t) => engine.transcript('a', t.cursor, { attempt: 1 }))),
  );
  const latest = await Effect.runPromise(engine.transcript('a'));
  const said = await Effect.runPromise(engine.say('a', 'hi'));
  const view = await Effect.runPromise(engine.view('a'));
  assert.deepEqual(
    [
      first.events.map((e) => e.id),
      rest.events,
      latest.events.map((e) => e.id),
      said.attempt,
      said.after,
      view.state.attempts.map((a) => [a.n, a.ended]),
    ],
    [
      ['one', 'two'],
      [],
      ['three'],
      2,
      { kind: 'text', id: 'three' },
      [
        [1, 'failed'],
        [2, null],
      ],
    ],
  );
});

/** The verb rows of `verb-harness.boundary.test.ts`, on the stand-in told the same declarations: the same refusals by the same tags. */
/** The tag a call failed with; one that succeeded fails the test. */
const verbTagOf = async (asked: Effect.Effect<unknown, { _tag: string }>) => (await Effect.runPromise(Effect.flip(asked)))._tag;

test('a verb only some harnesses answer: unknown, undeclared and none refused in its own error, on the stand-in', async () => {
  {
    const engine = builtEngine(
      testEngine({
        harnesses: [
          { name: 'plain', can: ['interrupt', 'answerAsk'] },
          { name: 'cmd', can: ['commandArgs', 'env', 'memoryLimit'] },
        ],
      }).layer,
    );
    {
      await Effect.runPromise(
        engine.file({ brief: 'b', cwd: '/r', id: 'on-cmd', harness: 'cmd', queued: true, config: { command: ['true'] } }),
      );
      const rows: Array<[string, Effect.Effect<unknown, { _tag: string }>, string]> = [
        ['quota of a harness the engine has not: unknown', engine.quota('nope'), 'QuotaRefused'],
        ['quota of one that declares none: undeclared', engine.quota('cmd'), 'QuotaRefused'],
        ['quota with none named, and none declaring it: none', engine.quota(), 'QuotaRefused'],
        ['interrupt of a task on a harness that declares none: undeclared', engine.interrupt('on-cmd'), 'InterruptRefused'],
        [
          'answerAsk of a task on a harness that declares none: undeclared',
          engine.answerAsk('on-cmd', { id: 'a', answers: {} }),
          'AnswerRefused',
        ],
        [
          'mcpState with no harness declaring mcp: none',
          engine.mcpState({ s: { type: 'http', url: 'https://e.example/mcp' } }),
          'McpStateRefused',
        ],
      ];
      for (const [name, asked, tag] of rows) assert.equal(await verbTagOf(asked), tag, name);
    }
  }
});

test('the records a test plants go as the engine takes them: one a task not asked names, and one in the user’s own folder, stay', async () => {
  const made = testEngine();
  const engine = builtEngine(made.layer);
  const record = (id: string, sessionId: string, place: 'Handed' | 'UsersOwn') => ({ name: `ae/${id}/1`, sessionId, place, bytes: 10 });
  for (const id of ['a', 'b']) {
    await Effect.runPromise(engine.file({ id, brief: 'work', cwd: '/r' }));
    made.settle(id, 'succeeded');
  }
  made.keeps('a', { sessions: [record('a', 'shared', 'Handed'), record('a', 'own', 'Handed'), record('a', 'home', 'UsersOwn')] });
  made.keeps('b', { sessions: [record('b', 'shared', 'Handed')] });
  const [task] = (await Effect.runPromise(engine.removeRecords(['a'], { yes: true }))).tasks;
  assert.deepEqual(
    task?.sessions.map((s) => [s.sessionId, s.bytes, s.left.map((l) => l.reason)]),
    [
      ['shared', 0, ['Named']],
      ['own', 10, []],
      ['home', 0, ['UsersOwn']],
    ],
  );
  const { tasks } = await Effect.runPromise(engine.kept());
  assert.deepEqual(
    tasks.map((t) => [t.records, t.sessions?.map((s) => s.sessionId)]),
    [
      [20, ['shared', 'home']],
      [10, ['shared']],
    ],
  );
});
