/**
 * Nemia on the api, the nemia group of `objects`' Api calling the entries of the package's command table by type, and the package's
 * refusals (`refusedAs`): `GET /api/nemia` says where she is and lists each binding that names her, none where none does, answering
 * no command, and the keeper's refusal of her folder's trust as `untrusted`, null once it is trusted;
 * `GET /api/nemia/memory` lists her facts, and
 * `/:fact` prints one, a fact she does not keep its 404; `/api/agents/nemia/instructions` reads her custom instructions, none at first,
 * writes them (blank words refused 422, nothing written) and clears them (words null); `/api/nemia/instructions` is no route.
 *
 * At shipped defaults, over the harness's scratch store (`root`) and its Claude Code folder (`config`), and an engine of the test's on
 * which no task is filed.
 */
import { config, root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { STATUS, engine } from 'agent-orchestrator';
import { addFactory, bindNemia } from 'agent-orchestrator/testing';
import { runWith } from './builtin-place.ts';
import { appOf, liveOf } from '../src/app.ts';
import { Engine } from '../src/store.ts';

const BOARD = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

/** An engine on which no task is filed, the app's and the command line's. */
const e = {
  ...engine(process.env),
  view: (id: string) => Effect.succeed({ id, phase: 'pending', state: { settled: null, attempts: [] } }),
} as never;

const app = appOf(Layer.merge(liveOf(), Layer.succeed(Engine)(e))).app;

/** Her folder in the store. */
const NEMIA = path.join(root, 'nemia');

/** The keeper's record of why it could not trust her folder, which it alone writes. */
const UNTRUSTED_FILE = path.join(NEMIA, 'untrusted.json');

/** The api's answer to `method` on `url` with `body`, as the board sends it. */
async function asked(method: string, url: string, body?: unknown) {
  const res = await app.request(url, { method, headers: BOARD, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe('Nemia on the api: where she is and each binding that names her, the keeper’s refusal of her folder’s trust, and her memory read', () => {
  const s = story(test);
  s.test('where Nemia is: resting, no task, no spend and no binding, where none names her', async () => {
    const read = await asked('GET', '/api/nemia');
    assert.equal(read.status, 200);
    assert.equal(read.body.state, 'resting');
    assert.equal(read.body.task, null);
    assert.equal(read.body.spend, null);
    assert.equal(read.body.outdated, false);
    assert.deepEqual(read.body.bindings, []);
  });
  s.test(
    "a binding that names her is said with its factory and role, at the api and the command line alike; the keeper's refusal of her folder is answered as untrusted",
    async () => {
      addFactory({ name: 'mill', volumes: [fs.mkdtempSync(path.join(root, 'mill-'))].map((r) => `${r}:rw`) });
      bindNemia(root, 'mill', 'edit');
      const before = await asked('GET', '/api/nemia');
      assert.equal('trust' in before.body, false, 'no command to run by hand is answered');
      assert.equal(before.body.untrusted, null, 'nothing refused: the keeper trusts her folder itself');
      assert.deepEqual(before.body.bindings, [{ factory: 'mill', binding: 'nemia', role: 'edit' }]);
      fs.mkdirSync(NEMIA, { recursive: true });
      fs.writeFileSync(UNTRUSTED_FILE, JSON.stringify({ refused: 'the file did not read: mend it' }));
      assert.equal(
        (await asked('GET', '/api/nemia')).body.untrusted,
        'the file did not read: mend it',
        "the keeper's refusal, as it wrote it",
      );
      const cli = await runWith(e, STATUS.handler({}));
      assert.equal(cli.untrusted, 'the file did not read: mend it', 'the same words at the command line');
      assert.deepEqual(cli.bindings, before.body.bindings, 'the same bindings');
      fs.writeFileSync(path.join(config, '.claude.json'), JSON.stringify({ projects: { [NEMIA]: { hasTrustDialogAccepted: true } } }));
      assert.equal((await asked('GET', '/api/nemia')).body.untrusted, null, 'trusted: nothing said, whatever record is left');
      fs.rmSync(UNTRUSTED_FILE);
    },
  );
  s.test(
    "her memory: the facts she keeps by name, one fact's words, and a fact she does not keep a 404 naming those she does",
    async () => {
      fs.mkdirSync(path.join(NEMIA, 'memory'), { recursive: true });
      fs.writeFileSync(path.join(NEMIA, 'memory', 'feed-cursor'), '42\n');
      const facts = await asked('GET', '/api/nemia/memory');
      assert.equal(facts.status, 200);
      assert.deepEqual(facts.body.facts, ['feed-cursor']);
      const one = await asked('GET', '/api/nemia/memory?fact=feed-cursor');
      assert.equal(one.status, 200);
      assert.deepEqual(one.body.fact, { name: 'feed-cursor', text: '42\n' });
      const none = await asked('GET', '/api/nemia/memory?fact=pending');
      assert.equal(none.status, 404);
      assert.match(String(none.body.message), /no fact named pending: she keeps feed-cursor/);
    },
  );
  s.test(
    'her custom instructions: none at first, written to her file and read back, blank words a 422 writing nothing, and cleared',
    async () => {
      const file = path.join(root, 'custom-instructions', 'nemia.md');
      const none = await asked('GET', '/api/agents/nemia/instructions');
      assert.equal(none.status, 200);
      assert.deepEqual(none.body, { name: 'nemia', file, words: null, error: null });
      const written = await asked('PUT', '/api/agents/nemia/instructions', { words: 'Answer in French.' });
      assert.equal(written.status, 200, String(written.body.message));
      assert.equal(written.body.words, 'Answer in French.');
      assert.equal(fs.readFileSync(file, 'utf8'), 'Answer in French.\n');
      assert.equal((await asked('GET', '/api/agents/nemia/instructions')).body.words, 'Answer in French.');
      const blank = await asked('PUT', '/api/agents/nemia/instructions', { words: '   ' });
      assert.equal(blank.status, 422);
      assert.equal(fs.readFileSync(file, 'utf8'), 'Answer in French.\n', 'a refused write leaves her words as they were');
      const cleared = await asked('PUT', '/api/agents/nemia/instructions', { words: null });
      assert.equal(cleared.status, 200);
      assert.deepEqual(cleared.body, { name: 'nemia', file, words: null, error: null, removed: true });
      assert.equal(fs.existsSync(file), false);
      assert.equal((await asked('GET', '/api/nemia/instructions')).status, 404, 'hers is the agent nemia’s: no route of her own');
    },
  );
});
