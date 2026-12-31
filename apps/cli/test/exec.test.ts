/**
 * `nemia exec` prints each stream of the line on its own and exits with the line's code, with 75 where it was not started in the time it
 * was given, with 124 where it was ended past its time, and with 125 wherever else it did not run to an end: refused by the api, its
 * stream cut, killed, and no daemon to ask. On the real api over a store with one run, behind a front that answers the line itself where a
 * case says how it went and hands every other request on.
 */
import { afterAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { keepSteps, plantRun } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const folder = scratch('nemia-exec-folder-');
const api = await servedStore('nemia-exec-', (root) => {
  fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
  plantRun(
    root,
    'r-1',
    JSON.stringify({
      id: 'r-1',
      repo: folder,
      workspace: folder,
      baseRef: 'abc123',
      branch: 'main',
      isolate: true,
      brief: 'Be asked for a line',
      workflowDir: path.join(root, 'no-such-workflow'),
      createdAt: '2026-09-14T06:00:00.000Z',
      stepsFiles: keepSteps(root, [{ name: 'implement', after: [], body: 'implement it.' }]),
      steps: {},
    }),
  );
});

/** What the front sends for the next line, and what it was asked; undefined hands the request to the api. */
let sent: string | undefined;
let body = '';
const front = http.createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const given = Buffer.concat(chunks);
  if (sent !== undefined && req.url?.endsWith('/exec')) {
    body = given.toString();
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    return res.end(sent);
  }
  const through = http.request(`${api.url}${req.url}`, { method: req.method, headers: req.headers }, (answer) => {
    res.writeHead(answer.statusCode ?? 500, answer.headers);
    answer.pipe(res);
  });
  return through.end(given);
});
await new Promise<void>((resolve) => front.listen(0, '127.0.0.1', resolve));
write(path.join(api.root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(front.address() as AddressInfo).port}` }));
afterAll(async () => {
  front.closeAllConnections();
  front.close();
  await api.stop();
});

const event = (name: string, data: object) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

describe("nemia exec exits with the line's own code, and 124 or 125 where it did not run to an end", () => {
  test('each stream is printed on its own, the code is the line’s, and the folder and the time are sent', async () => {
    sent =
      event('output', { stream: 'stdout', text: 'built\n' }) +
      event('output', { stream: 'stderr', text: 'one warning\n' }) +
      event('ended', { reason: 'Exited', exitCode: 3 });
    const said = await api.nemia(['exec', 'r-1', '--workdir', folder, '--timeout', '60', 'npm ci && npm test']);
    assert.deepEqual(said, { code: 3, out: 'built\n', err: 'one warning\n' });
    assert.deepEqual(JSON.parse(body), { command: 'npm ci && npm test', workdir: folder, timeoutSeconds: 60 });
  });

  test('each --secret is sent as the reference it names, and one that is no reference is refused with nothing sent', async () => {
    sent = event('ended', { reason: 'Exited', exitCode: 0 });
    const given = ['--secret', 'GITHUB_TOKEN=github/token', '--secret', 'NPM_TOKEN=npm/publish'];
    assert.equal((await api.nemia(['exec', 'r-1', ...given, 'true'])).code, 0);
    const ref = (name: string, key: string) => ({ valueFrom: { secretKeyRef: { name, key } } });
    assert.deepEqual(JSON.parse(body), {
      command: 'true',
      env: { GITHUB_TOKEN: ref('github', 'token'), NPM_TOKEN: ref('npm', 'publish') },
    });
    body = '';
    assert.notEqual((await api.nemia(['exec', 'r-1', '--secret', 'GITHUB_TOKEN=github', 'true'])).code, 0);
    assert.equal(body, '');
  });

  test('75: not started in the time it was given, with what it waited for on stderr, and what it asks and waits is sent', async () => {
    const message = 'waits for memory: needs 1Gi, 512Mi free';
    sent = event('ended', { reason: 'NotAdmitted', exitCode: null, message });
    const said = await api.nemia(['exec', 'r-1', '--start-timeout', '10', '--memory-request', '1Gi', 'npm ci']);
    assert.deepEqual([said.code, said.out], [75, '']);
    assert.ok(said.err.includes(message), said.err);
    assert.deepEqual(JSON.parse(body), { command: 'npm ci', startTimeoutSeconds: 10, memoryRequest: '1Gi' });
  });

  test.each([
    ['its stream is cut', 125, event('output', { stream: 'stdout', text: 'begun\n' })],
    ['it was killed', 125, event('ended', { reason: 'Killed', exitCode: null })],
    ['it ended past its time', 124, event('ended', { reason: 'DeadlineExceeded', exitCode: null })],
    ['the api refuses it', 125, undefined],
  ])('no code of its own: %s, %i', async (_why, code, stream) => {
    sent = stream;
    const said = await api.nemia(['exec', 'r-1', '--workdir', folder, 'true']);
    assert.equal(said.code, code, said.err);
    assert.notEqual(said.err, '');
  });

  test('125: no daemon to ask', async () => {
    const lease = path.join(api.root, 'daemon.json');
    const kept = fs.readFileSync(lease, 'utf8');
    fs.rmSync(lease);
    const said = await api.nemia(['exec', 'r-1', 'true']);
    fs.writeFileSync(lease, kept);
    assert.equal(said.code, 125, said.err);
  });
});
