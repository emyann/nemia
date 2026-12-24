/**
 * `nemia factory upgrade` onto a version that counts on the wall, typed for a machine that cannot make one: what to install is printed
 * before the upgrade is filed, nothing where the plan warns of nothing, and nothing is filed where the dry run that would warn fails. The
 * api is a stub that keeps what it was asked and refuses the filing, so what was printed was printed before anything was written.
 */
import { afterAll, beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { FactoryUpgradePlan } from 'objects';
import { scratch } from 'test-kit/scratch';
import { ambient } from './ambient.ts';
import { type Said, write } from './served.ts';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const UNWALLED = { message: 'no wall here', fixes: [{ message: 'install the wall', command: 'install-the-wall' }] };
const PLAN: FactoryUpgradePlan = {
  kind: 'upgrade',
  name: 'team',
  from: '1.0.0',
  to: '2.0.0',
  merge: { base: 'common', merged: [], conflicts: [] },
  next: { line: 'nemia factory upgrade team --to 2.0.0', digest: 'd', dropped: [] },
};

/** A refusal of the api's, of `code` and `reason`. */
const refusal = (code: number, reason: string) => ({
  code,
  body: { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', code, reason, message: 'refused by the stub' },
});

/** The upgrades the stub was asked, in order, and what it answers their dry run. */
const asked: string[] = [];
const dryRun: { answer: { code: number; body: unknown } } = { answer: { code: 200, body: PLAN } };
beforeEach(() => void asked.splice(0));

const stub = http.createServer((req, res) => {
  const url = req.url ?? '';
  if (url.startsWith('/api/factories/')) asked.push(url);
  const { code, body } =
    url === '/api/health' ? { code: 200, body: { ok: true } } : url.includes('dryRun=All') ? dryRun.answer : refusal(409, 'Conflict');
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
});
await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
afterAll(() => {
  stub.closeAllConnections();
  stub.close();
});

const root = path.join(scratch('nemia-upgrade-unwalled-'), 'store');
write(path.join(root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(stub.address() as AddressInfo).port}` }));

/** The two requests of an upgrade: its dry run, then its filing. */
const BOTH = ['/api/factories/team/upgrade?dryRun=All', '/api/factories/team/upgrade'];

/** `nemia factory upgrade team <words>` typed at the stub, waited on for its end. */
function upgraded(...words: string[]) {
  const env = { ...ambient('NEMIA_ON_INSTALLED'), WF_ROOT: root, NEMIA_DAEMON_START: 'off' };
  const child = spawn(process.execPath, [CLI, 'factory', 'upgrade', 'team', ...words], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

describe('what the machine lacks and the command that installs it are printed before the upgrade is filed', () => {
  for (const words of [
    ['--to', '2.0.0'],
    ['--set', 'key=value', '--plan', 'd'],
  ])
    test(`typed with ${words.join(' ')}`, async () => {
      dryRun.answer = { code: 200, body: { ...PLAN, unwalled: UNWALLED } };
      const { code, out } = await upgraded(...words);
      assert.notEqual(code, 0);
      assert.deepEqual(asked, BOTH);
      assert.match(out, /^no wall: .*no wall here$/m);
      assert.ok(out.includes('install-the-wall'), out);
    });
});

test('nothing is printed where the plan warns of nothing', async () => {
  dryRun.answer = { code: 200, body: PLAN };
  const { out } = await upgraded('--to', '2.0.0');
  assert.deepEqual(asked, BOTH);
  assert.equal(out, '');
});

test('a dry run the api refuses for what was asked leaves the filing to be refused in its own words', async () => {
  dryRun.answer = refusal(422, 'Invalid');
  assert.notEqual((await upgraded('--to', '2.0.0')).code, 0);
  assert.deepEqual(asked, BOTH);
});

describe('REFUSED: nothing is filed where the dry run fails for another reason', () => {
  for (const [why, answer] of [
    ['an answer that holds no refusal', { code: 502, body: {} }],
    ['an answer that does not read as a plan', { code: 200, body: { kind: 'upgrade' } }],
    ["the api's own error", refusal(500, 'InternalError')],
  ] as const)
    test(why, async () => {
      dryRun.answer = answer;
      assert.notEqual((await upgraded('--to', '2.0.0')).code, 0);
      assert.deepEqual(asked, BOTH.slice(0, 1));
    });
});
