/**
 * A harness's account signed in to from the board (src/readiness/readiness.ts, `/api/readiness/sign-ins/:harness`), on the runtime's
 * stand-in engine: the real one spawns Claude Code and waits on a person's browser, which no api test does.
 *
 * The rules: an `admin` starts a sign-in, sends the code and reads it connected; the code a person pastes is nowhere afterwards — in no
 * file of the store, no feed entry, no audit event, no line the app printed and no response — and a long-lived token pasted as a code is
 * refused 422 and is nowhere either; a caller without `admin` is refused 403 on the three writes and may read the state; and the MCP port
 * offers no tool for any of it.
 */
import { PERSON_TOKEN, root, userToken } from './harness.ts';
import { afterEach, beforeEach, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const BOARD = {
  'content-type': 'application/json',
  'sec-fetch-site': 'same-origin',
  origin: 'http://localhost:5173',
  host: '127.0.0.1:8787',
};

const PLANTED = 'PLANTED-CODE-7f3a';
const CREDENTIAL = 'sk-ant-oat01-PLANTED-9c2e';
const URL = '/api/readiness/sign-ins/claude';

/** What the app printed while a test ran, stream by stream. */
const printed: string[] = [];

const writes: Array<ReturnType<typeof vi.spyOn>> = [];
beforeEach(() => {
  printed.length = 0;
  writes.length = 0;
  writes.push(vi.spyOn(process.stdout, 'write'), vi.spyOn(process.stderr, 'write'));
});
afterEach(() => vi.restoreAllMocks());

/** A request presenting `bearer`, answered as its status and its body as text, so a search reads every byte. */
const sent = async (method: string, url: string, bearer: string, body?: unknown) => {
  const res = await app().request(url, {
    method,
    headers: { ...BOARD, authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, text: await res.text() };
};

/** Every file under `dir`, read whole. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: inference cannot give its own type
const filesUnder = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const file = path.join(dir, e.name);
    if (e.isDirectory()) return filesUnder(file);
    return e.isFile() ? [fs.readFileSync(file, 'latin1')] : [];
  });

const reasonOf = (text: string) => (JSON.parse(text) as { details?: { causes?: { reason?: string }[] } }).details?.causes?.[0]?.reason;

test('an admin signs in, the pasted code is nowhere afterwards, and a pasted credential is refused and nowhere either', async () => {
  const seen: string[] = [];
  const started = await sent('POST', URL, PERSON_TOKEN);
  assert.equal(started.status, 200, started.text);
  assert.equal((JSON.parse(started.text) as { state: string }).state, 'waiting');
  seen.push(started.text);

  const credential = await sent('POST', `${URL}/code`, PERSON_TOKEN, { code: CREDENTIAL });
  assert.equal(credential.status, 422);
  assert.equal(reasonOf(credential.text), 'Credential');
  seen.push(credential.text);

  const coded = await sent('POST', `${URL}/code`, PERSON_TOKEN, { code: `${PLANTED}#STATE` });
  assert.equal(coded.status, 200, coded.text);
  assert.equal((JSON.parse(coded.text) as { state: string }).state, 'connected');
  seen.push(coded.text);
  seen.push((await sent('GET', URL, PERSON_TOKEN)).text);
  seen.push((await sent('GET', '/api/auditevents', PERSON_TOKEN)).text);
  seen.push((await sent('GET', '/api/feed', PERSON_TOKEN)).text);
  assert.equal(standIn().accountCodes.count, 1);

  for (const spy of writes) for (const call of spy.mock.calls) printed.push(String(call[0]));
  const everywhere = [...seen, ...filesUnder(root), ...printed].join('\n');
  assert.ok(!everywhere.includes(PLANTED), 'the pasted code is in a response, a record, the feed, an audit event or a log line');
  assert.ok(
    !everywhere.includes('PLANTED-9c2e'),
    'the pasted credential is in a response, a record, the feed, an audit event or a log line',
  );
});

test('REFUSED 403: a caller without admin starts, sends a code to and cancels nothing, and may read the state', async () => {
  for (const role of ['view', 'edit']) {
    const bearer = userToken(`sign-in-${role}`, `sign-in-${role}`, role);
    assert.equal((await sent('POST', URL, bearer)).status, 403, role);
    assert.equal((await sent('POST', `${URL}/code`, bearer, { code: 'CODE' })).status, 403, role);
    assert.equal((await sent('DELETE', URL, bearer)).status, 403, role);
    assert.equal((await sent('GET', URL, bearer)).status, 200, role);
  }
  assert.deepEqual(standIn().accountSignIns, []);
});

test('a harness with no account sign-in is 404, a code with none waiting 409, and a cancel reads none', async () => {
  const unknown = await sent('POST', '/api/readiness/sign-ins/nosuch', PERSON_TOKEN);
  assert.equal(unknown.status, 404);
  assert.equal(reasonOf(unknown.text), 'NoAccountSignIn');
  assert.equal((await sent('GET', '/api/readiness/sign-ins/nosuch', PERSON_TOKEN)).status, 404);
  const none = await sent('POST', `${URL}/code`, PERSON_TOKEN, { code: 'CODE' });
  assert.equal(none.status, 409);
  assert.equal(reasonOf(none.text), 'NoneWaiting');
  const cancelled = await sent('DELETE', URL, PERSON_TOKEN);
  assert.equal(cancelled.status, 200);
  assert.equal((JSON.parse(cancelled.text) as { state: string }).state, 'none');
});
