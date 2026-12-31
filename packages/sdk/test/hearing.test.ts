/**
 * Events handed over on a stand-in api: a hook that throws, a repeat, a place lost, a first start, an api that is down. Which event is
 * handed over next and how often a hook is tried are laws of `contracts/events.contract.ts`; here is the wiring.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { hearing } from '../src/hearing.ts';
import { program } from '../src/index.ts';
import { eventAt, standIn, until, working } from './stand-in.ts';

const teller = () => program({ name: 'teller', description: 'Tells.' });
const placeOf = (dir: string) => JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8')) as { after: string; settled: string[] };

test('a first start is handed no old event, a repeat is skipped, and a restart goes on from the place', async () => {
  const api = await standIn();
  api.emit(eventAt(1, 'old'));
  const dir = scratch('sdk-hearing-');
  const heard: string[] = [];
  const p = teller();
  p.on('RunFailed', { workflow: 'build', labels: { team: 'web' } }, ({ event }) => heard.push(event.id));
  const first = working(api, p);
  void hearing({ ...first.made, stateDirectory: dir });
  await until(() => api.watching('events'));
  const web = { team: 'web' };
  api.emit(eventAt(2, 'a', 'RunFailed', web));
  api.repeat(eventAt(2, 'a', 'RunFailed', web));
  api.emit(eventAt(3, 'a', 'RunFailed', { team: 'api' }));
  api.emit(eventAt(4, 'b', 'RunFailed', web));
  await until(() => placeOf(dir).after === '4');
  first.stop();
  await until(() => !api.watching('events'));
  api.emit(eventAt(5, 'c', 'RunFailed', web));
  void hearing({ ...working(api, p).made, stateDirectory: dir });
  await until(() => heard.length === 3);
  assert.deepEqual(heard, ['2', '4', '5']);
});

test('a hook that throws is tried 4 times, then dropped, while the later events of its run go on', async () => {
  const api = await standIn();
  const dir = scratch('sdk-hearing-');
  const heard: string[] = [];
  const p = teller();
  p.on('RunFailed', ({ event }) => {
    heard.push(event.id);
    if (event.id === '1') throw new Error('the channel is down');
  });
  const { made, lines, pass } = working(api, p);
  void hearing({ ...made, stateDirectory: dir });
  await until(() => api.watching('events'));
  api.emit(eventAt(1, 'a'));
  api.emit(eventAt(2, 'a'));
  await until(() => heard.includes('2') && placeOf(dir).settled.includes('2'));
  assert.equal(placeOf(dir).after, '0', 'the place waits for the first');
  for (const [count, pause] of [
    [2, 1_000],
    [3, 10_000],
    [4, 60_000],
  ] as const) {
    await until(() => lines.length === count - 1);
    await pass(pause);
    await until(() => heard.filter((id) => id === '1').length === count);
  }
  await until(() => placeOf(dir).after === '2');
  assert.match(lines.at(-1) ?? '', /dropped/);
});

test('a place the feed no longer holds, and one that does not read, start from now and say what was skipped', async () => {
  const p = teller();
  const heard: string[] = [];
  p.on('RunFailed', ({ event }) => heard.push(event.id));
  for (const held of [JSON.stringify({ after: '1', settled: [], at: '2026-01-02T03:04:05.000Z' }), 'torn']) {
    const api = await standIn();
    api.emit(eventAt(7, 'old'));
    api.state.oldest = 5;
    const dir = scratch('sdk-hearing-');
    fs.writeFileSync(path.join(dir, 'events.json'), held);
    const { made, lines, move } = working(api, p);
    void hearing({ ...made, stateDirectory: dir });
    await until(() => {
      move(2_000);
      return api.watching('events');
    });
    const skipped = lines.filter((line) => line.includes('skipped'));
    assert.equal(skipped.length, 1);
    if (held !== 'torn') assert.match(skipped[0] ?? '', /2026-01-02T03:04:05/);
    api.emit(eventAt(8, 'new'));
    await until(() => placeOf(dir).after === '8');
  }
  assert.deepEqual(heard, ['8', '8']);
});

test('a feed made again under a running program gives its cursors again, and each event of it is handed over', async () => {
  const api = await standIn();
  const dir = scratch('sdk-hearing-');
  const heard: string[] = [];
  const end = new Map<string, () => void>();
  const p = teller();
  p.on('RunFailed', async ({ event }) => {
    heard.push(event.run);
    if (event.id === '10') await new Promise<void>((resolve) => end.set(event.run, resolve));
  });
  const { made, lines, pass } = working(api, p);
  void hearing({ ...made, stateDirectory: dir });
  await until(() => api.watching('events'));
  api.emit(eventAt(9, 'a'));
  api.emit(eventAt(10, 'slow'));
  await until(() => end.has('slow') && placeOf(dir).after === '9');
  api.rebuild(2);
  await pass(2_000);
  await pass(2_000);
  await until(() => api.watching('events'));
  assert.equal(lines.filter((line) => line.includes('skipped')).length, 1);
  api.emit(eventAt(9, 'b'));
  api.emit(eventAt(10, 'new'));
  await until(() => end.has('new'));
  end.get('slow')?.();
  api.emit(eventAt(11, 'c'));
  await until(() => placeOf(dir).settled.includes('11'));
  assert.equal(placeOf(dir).after, '9', 'the old event at 10 ended, not the new one');
  end.get('new')?.();
  await until(() => placeOf(dir).after === '11');
  assert.deepEqual(heard, ['a', 'slow', 'b', 'new', 'c']);
});

test('an api that is down spends no try of a hook, and holds its event', async () => {
  const api = await standIn();
  const dir = scratch('sdk-hearing-');
  const p = program({ name: 'teller', description: 'Tells.', settings: { room: 'string' } });
  const heard: string[] = [];
  p.on('RunFailed', ({ event, settings }) => heard.push(`${event.id} ${settings.room}`));
  api.state.settings = [{ name: 'room', type: 'string', value: 'ops', default: null }];
  const { made, lines, pass } = working(api, p);
  void hearing({ ...made, stateDirectory: dir });
  await until(() => api.watching('events'));
  api.state.down = true;
  api.emit(eventAt(1, 'a'));
  for (let times = 1; times <= 6; times += 1) {
    await until(() => lines.filter((line) => line.includes('not called')).length === times);
    if (times === 6) api.state.down = false;
    await pass(5_000);
  }
  await until(() => heard.length === 1);
  assert.deepEqual(heard, ['1 ops']);
});
