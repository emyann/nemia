/**
 * Conditions and duties answered on a stand-in api: what wakes the program, what holds a question and what does not. When a question is
 * due and how long it rests are laws of `contracts/asks.contract.ts`; here is the wiring.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { answering } from '../src/answering.ts';
import { program } from '../src/index.ts';
import { runOf, standIn, until, waits, working } from './stand-in.ts';

const gate = () => program({ name: 'gate', description: 'Answers.' });

test('a frame wakes the program at once, and with no frame the list does', async () => {
  const api = await standIn();
  const p = gate();
  p.condition('ci', () => ({ status: 'True', message: 'green' }));
  const { made, pass } = working(api, p);
  void answering(made);
  await until(() => api.watching('runs'));
  api.put(runOf('told', { steps: [waits('ci')] }));
  await until(() => api.writes.length === 1);
  assert.deepEqual(api.writes[0], {
    path: '/api/namespaces/mill/runs/told/steps/implement/conditions/ci',
    body: { status: 'True', message: 'green', try: 1 },
  });
  api.state.runs.set('untold', runOf('untold', { steps: [waits('ci')] }));
  await pass(30_000);
  await until(() => api.writes.length === 2);
  assert.match(api.writes[1]?.path ?? '', /untold/);
});

test('a condition not reached is not asked, and one reached is; the write of its own Unknown asks nothing before its pause', async () => {
  const api = await standIn();
  const p = gate();
  let asked = 0;
  p.condition('ci', { states: ['Running'] }, () => {
    asked += 1;
    return { status: 'Unknown', reason: 'Running', message: `look ${asked}`, again: 60 };
  });
  api.state.runs.set('r', runOf('r', { steps: [waits('ci', { ahead: false })] }));
  const { made, pass } = working(api, p);
  void answering(made);
  await until(() => api.watching('runs'));
  assert.equal(asked, 0);
  api.put(runOf('r', { steps: [waits('ci')] }));
  await until(() => api.writes.length === 1);
  assert.equal(api.writes[0]?.body.again, undefined);
  api.put(runOf('r', { steps: [waits('ci', { status: 'Unknown' })] }));
  api.put(runOf('other', { steps: [waits('ci')] }));
  await until(() => api.writes.length === 2);
  assert.equal(asked, 2, 'once for each run');
  await pass(60_000, 2);
  await until(() => asked === 4);
});

test('an answer to an earlier try is skipped, and the new try is asked', async () => {
  const api = await standIn();
  const p = gate();
  const tries: number[] = [];
  p.condition('ci', ({ try: tried }) => {
    tries.push(tried);
    return { status: 'True' };
  });
  api.state.refuse = { code: 409, reason: 'Conflict', message: 'another try' };
  api.state.runs.set('r', runOf('r', { steps: [waits('ci')] }));
  const { made, lines } = working(api, p);
  void answering(made);
  await until(() => lines.some((line) => line.includes('skipped')));
  await until(() => api.watching('runs'));
  api.state.refuse = undefined;
  api.put(runOf('r', { steps: [waits('ci', { tried: 2 })] }));
  await until(() => api.writes.length === 1);
  assert.deepEqual([tries, api.writes[0]?.body.try], [[1, 2], 2]);
});

test('a slow hook of one run holds up no other run, and its own run is asked nothing else', async () => {
  const api = await standIn();
  const p = gate();
  const asked: string[] = [];
  p.condition('ci', async ({ run: { metadata } }) => {
    asked.push(`ci ${metadata.name}`);
    if (metadata.name === 'slow') await new Promise(() => {});
    return { status: 'True' };
  });
  p.condition('turn', ({ run: { metadata } }) => {
    asked.push(`turn ${metadata.name}`);
    return { status: 'True' };
  });
  const both = [waits('ci'), { ...waits('turn'), name: 'land' }];
  api.state.runs.set('slow', runOf('slow', { steps: both }));
  api.state.runs.set('quick', runOf('quick', { steps: both }));
  void answering(working(api, p).made);
  await until(() => api.writes.length === 2);
  assert.deepEqual(
    asked.filter((one) => one.endsWith('slow')),
    ['ci slow'],
  );
});

test('a duty is answered for its asking, a failed one is asked again, and a hook that throws writes nothing', async () => {
  const api = await standIn();
  const p = gate();
  let calls = 0;
  p.duty('ready', { phase: 'setup' }, () => {
    calls += 1;
    if (calls === 1) throw new Error('no database yet');
    return calls === 2 ? { status: 'False', message: 'full' } : { status: 'True' };
  });
  const owes = (state: string, message?: string) =>
    runOf('r', { setup: [{ name: 'ready', state, asked: { try: 3, late: false, at: 'x', ...(message ? { message } : {}) } }] });
  api.state.runs.set('r', owes('pending'));
  const { made, lines, pass } = working(api, p);
  void answering(made);
  await until(() => lines.some((line) => line.includes('no database yet')));
  assert.equal(api.writes.length, 0);
  await pass(5_000);
  await until(() => api.writes.length === 1);
  assert.deepEqual(api.writes[0], {
    path: '/api/namespaces/mill/runs/r/conditions/ready',
    body: { status: 'False', message: 'full', try: 3 },
  });
  api.put(owes('failed', 'full'));
  await pass(30_000);
  await until(() => api.writes.length === 2);
  assert.equal(api.writes[1]?.body.status, 'True');
});

test('a run that left the selection is not asked, and a watch that ended is opened again', async () => {
  const api = await standIn();
  const p = gate();
  const asked: string[] = [];
  p.condition('ci', ({ run: { metadata } }) => {
    asked.push(metadata.name);
    return { status: 'Unknown' };
  });
  api.state.runs.set('over', runOf('over', { steps: [waits('ci')] }));
  const { made, pass, lines } = working(api, p);
  void answering(made);
  await until(() => api.writes.length === 1 && api.watching('runs'));
  api.drop('over');
  api.put(runOf('first', { steps: [waits('ci')] }));
  await until(() => asked.includes('first'));
  api.cut();
  await until(() => lines.some((line) => line.includes('cannot be followed')));
  await pass(2_000);
  await until(() => api.watching('runs'));
  api.put(runOf('again', { steps: [waits('ci')] }));
  await until(() => asked.includes('again'));
  await pass(28_000);
  api.put(runOf('last', { steps: [waits('ci')] }));
  await until(() => asked.includes('last'));
  assert.equal(asked.filter((name) => name === 'over').length, 1);
});

test('a setting is read for each call: a new value is seen at the next one, and one with none calls no hook', async () => {
  const api = await standIn();
  const p = program({ name: 'gate', description: 'Answers.', settings: { region: 'string' } });
  const seen: string[] = [];
  p.condition('ci', ({ settings }) => {
    seen.push(settings.region);
    return { status: 'Unknown' };
  });
  const setting = (value: string | null) => [{ name: 'region', type: 'string', value, default: null }];
  api.state.settings = setting(null);
  api.state.runs.set('r', runOf('r', { steps: [waits('ci')] }));
  const { made, lines, pass } = working(api, p);
  void answering(made);
  await until(() => lines.some((line) => line.includes('region')));
  assert.deepEqual(seen, []);
  api.state.settings = setting('here');
  await pass(5_000);
  await until(() => api.writes.length === 1);
  api.state.settings = setting('there');
  await pass(30_000);
  await until(() => seen.length === 2);
  assert.deepEqual(seen, ['here', 'there']);
});

test('an answered condition is looked at again only by a hook that revisits, while its try stands checked, and Unknown replaces the answer', async () => {
  const api = await standIn();
  const p = gate();
  const asked: string[] = [];
  let word: 'True' | 'False' | 'Unknown' = 'False';
  p.condition('ci', { revisit: true }, ({ run: { metadata }, was }) => {
    asked.push(`${metadata.name} ${was.status}`);
    return { status: word };
  });
  p.condition('turn', ({ run: { metadata } }) => {
    asked.push(`${metadata.name} turn`);
    return { status: 'False' };
  });
  const stands = (reason: string, status: string | null) => runOf('r', { steps: [{ ...waits('ci', { status }), reason }] });
  const put = async (reason: string, status: string, mark: string) => {
    api.put(stands(reason, status));
    api.put(runOf(mark, { steps: [waits('turn')] }));
    await until(() => asked.includes(`${mark} turn`));
  };
  api.state.runs.set('r', stands('Checking', null));
  api.state.runs.set('once', runOf('once', { steps: [waits('turn')] }));
  const { made, pass } = working(api, p);
  void answering(made);
  await until(() => api.writes.length === 2 && api.watching('runs'));
  await put('CheckFailed', 'False', 'failed');
  await pass(30_000);
  await until(() => asked.filter((one) => one === 'r False').length === 1);
  assert.equal(api.writes.length, 3, 'the same answer is not written again');
  word = 'Unknown';
  await pass(30_000);
  await until(() => api.writes.length === 4);
  assert.deepEqual([api.writes[3]?.body.status, api.writes[3]?.body.try], ['Unknown', 1]);
  await put('Checking', 'Unknown', 'judging');
  word = 'True';
  await pass(30_000);
  await until(() => api.writes.at(-1)?.body.status === 'True');
  await put('Settled', 'True', 'settled');
  await pass(30_000);
  api.put(runOf('last', { steps: [waits('turn')] }));
  await until(() => asked.includes('last turn'));
  assert.deepEqual(asked, [
    'r null',
    'once turn',
    'failed turn',
    'r False',
    'r False',
    'judging turn',
    'r Unknown',
    'settled turn',
    'last turn',
  ]);
});

test('a condition left Unknown so long that its step awaits a person is asked still, and one decided is looked at again', async () => {
  const api = await standIn();
  const p = gate();
  const asked: string[] = [];
  p.condition('turn', ({ was }) => {
    asked.push(`turn ${was.status}`);
    return { status: 'True' };
  });
  p.condition('ci', { revisit: true }, ({ was }) => {
    asked.push(`ci ${was.status}`);
    return { status: 'Unknown' };
  });
  const overdue = (name: string, status: string) => ({ ...waits(name, { status }), reason: 'AwaitingCondition' });
  api.state.runs.set('waiting', runOf('waiting', { steps: [overdue('turn', 'Unknown')] }));
  api.state.runs.set('decided', runOf('decided', { steps: [overdue('ci', 'True')] }));
  api.state.runs.set('plain', runOf('plain', { steps: [waits('turn')] }));
  void answering(working(api, p).made);
  await until(() => api.writes.length === 3);
  assert.deepEqual(asked.toSorted(), ['ci True', 'turn Unknown', 'turn null']);
  const said = Object.fromEntries(api.writes.map(({ path, body }) => [path.split('/')[5], body.status]));
  assert.deepEqual(said, { waiting: 'True', decided: 'Unknown', plain: 'True' });
});
