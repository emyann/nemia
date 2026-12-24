/**
 * `nemia factory upgrade` onto a version that counts on the wall, typed for a machine that cannot make one: what to install is printed
 * before the upgrade is filed, and nothing where the plan warns of nothing. The api is a stub that keeps what it was asked and refuses
 * the filing, so what was printed was printed before anything was written.
 */
import { afterAll, beforeEach, test } from 'vitest';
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

/** The upgrades the stub was asked, in order, and the plan its dry run answers. */
const asked: string[] = [];
const answers = { plan: PLAN };
beforeEach(() => void asked.splice(0));

const stub = http.createServer((req, res) => {
  const url = req.url ?? '';
  if (url.startsWith('/api/factories/')) asked.push(url);
  const body = url === '/api/health' ? { ok: true } : url.includes('dryRun=All') ? answers.plan : undefined;
  res.writeHead(body === undefined ? 409 : 200, { 'content-type': 'application/json' });
  res.end(
    JSON.stringify(
      body ?? { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', code: 409, reason: 'Conflict', message: 'refused by the stub' },
    ),
  );
});
await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
afterAll(() => {
  stub.closeAllConnections();
  stub.close();
});

const root = path.join(scratch('nemia-upgrade-unwalled-'), 'store');
write(path.join(root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(stub.address() as AddressInfo).port}` }));

/** `nemia factory upgrade team --to 2.0.0` typed at the stub, waited on for its end. */
function upgraded() {
  const env = { ...ambient('NEMIA_ON_INSTALLED'), WF_ROOT: root, NEMIA_DAEMON_START: 'off' };
  const child = spawn(process.execPath, [CLI, 'factory', 'upgrade', 'team', '--to', '2.0.0'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (chunk) => (out += chunk));
  child.stderr.on('data', (chunk) => (err += chunk));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, out, err }));
  }) satisfies Promise<Said>;
}

test('what the machine lacks and the command that installs it are printed before the upgrade is filed', async () => {
  answers.plan = { ...PLAN, unwalled: UNWALLED };
  const { code, out } = await upgraded();
  assert.notEqual(code, 0);
  assert.deepEqual(asked, ['/api/factories/team/upgrade?dryRun=All', '/api/factories/team/upgrade']);
  assert.match(out, /^no wall: .*no wall here$/m);
  assert.ok(out.includes('install-the-wall'), out);
});

test('nothing is printed where the plan warns of nothing', async () => {
  answers.plan = PLAN;
  const { out } = await upgraded();
  assert.equal(asked.length, 2);
  assert.equal(out, '');
});
