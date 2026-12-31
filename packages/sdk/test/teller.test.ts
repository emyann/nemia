/**
 * The example the README and the docs site show, `examples/teller.ts`, at work: a failed build is told to the channel, no other event
 * is.
 */
import { onTestFinished, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { scratch } from 'test-kit/scratch';
import teller from '../examples/teller.ts';
import { hearing } from '../src/hearing.ts';
import { readmePrograms, TELLER } from './readme.ts';
import { eventAt, standIn, until, working } from './stand-in.ts';

/** A channel on loopback that refuses its first `refusals` posts: what it was told, and its address. */
const channel = async (refusals = 0) => {
  const told: unknown[] = [];
  const server = http.createServer((req, res) => {
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => {
      told.push(JSON.parse(text));
      res.statusCode = told.length > refusals ? 200 : 500;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => void server.close());
  return { told, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` };
};

test('the example tells the channel of a failed build, and of nothing else', async () => {
  const api = await standIn();
  const { told, url } = await channel();
  api.state.settings = [{ name: 'webhook', type: 'string', value: url, default: null }];
  void hearing({ ...working(api, teller).made, stateDirectory: scratch('sdk-teller-') });
  await until(() => api.watching('events'));
  api.emit(eventAt(1, 'fine', 'RunFinished'));
  api.emit(eventAt(2, 'chore', 'RunFailed', { workflow: 'quick' }));
  api.emit(eventAt(3, 'broken'));
  await until(() => told.length > 0);
  assert.deepEqual(told, [{ text: 'broken failed in mill' }]);
});

test('a build the channel refuses is told again', async () => {
  const api = await standIn();
  const { told, url } = await channel(1);
  api.state.settings = [{ name: 'webhook', type: 'string', value: url, default: null }];
  const { made, pass } = working(api, teller);
  void hearing({ ...made, stateDirectory: scratch('sdk-teller-') });
  await until(() => api.watching('events'));
  api.emit(eventAt(1, 'broken'));
  await until(() => told.length === 1);
  await pass(1_000);
  await until(() => told.length === 2);
  assert.deepEqual(told[1], told[0]);
});

test('the README shows the example as it is', () => {
  const shown = readmePrograms().find(([, name]) => name === 'teller.ts')?.[2];
  assert.equal(shown, fs.readFileSync(TELLER, 'utf8'));
});
