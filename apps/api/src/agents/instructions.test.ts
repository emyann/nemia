/**
 * A person's custom instructions for an agent (handlers.ts, the Agent's `…/agents/<name>/instructions`): read, written and cleared in a
 * scratch store, for an agent of a scratch repository and one of yours; read in any namespace and written in `default` alone, one record
 * per agent's name. Every write is read back from disk, and every refusal is made to refuse, asserted on its status and a fragment of its
 * words, with the folder as it was.
 *
 * One story — a person putting custom instructions, reading them back, saving over a file that does not read, and clearing them — then
 * one table of what the paths refuse.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { writeCustomInstructions } from 'agent-orchestrator';
import { addFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { app } from '../app.ts';
import { story } from 'test-kit/checkpoints';
/**
 * The scratch repository, which the factory `elsewhere` works on: read in `default` by its `?repo=`, which that factory lets the api
 * read.
 */
const repo = scratch('nemia-api-custom-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
addFactory({ name: 'elsewhere', volumes: [repo].map((r) => `${r}:rw`) });

type CustomInstructionsAnswer = import('objects').AgentInstructions;

/** Where an agent's custom instructions are, read on the scratch repository. */
const at = (name: string) => `/api/agents/${name}/instructions?repo=${encodeURIComponent(repo)}`;

/** Where they were once read, in a namespace: no route now. */
const inNamespace = (name: string, namespace = 'default') =>
  `/api/namespaces/${namespace}/agents/${name}/instructions?repo=${encodeURIComponent(repo)}`;

const CUSTOM = path.join(root, 'custom-instructions');

fs.mkdirSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
fs.writeFileSync(path.join(repo, 'workflows', 'agents', 'scribe.md'), '---\ndescription: Writes it down.\n---\nWrite it down.\n');
fs.mkdirSync(path.join(root, 'workflows', 'agents'), { recursive: true });
fs.writeFileSync(path.join(root, 'workflows', 'agents', 'archivist.md'), '---\ndescription: Files it away.\n---\nFile it away.\n');

const json = { 'content-type': 'application/json' };
/** A clear of `url`: the words null. */
const clear = (url: string) => send('PUT', url, { words: null });

/** A request to `url` with `body`: a write, or, with words null, a clear. */
const send = (method: string, url: string, body: unknown, headers: Record<string, string> = json) =>
  app.request(url, {
    method,
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** What the store's custom-instructions folder holds: each file's text by its name, `{}` when there is no folder. */
const held = () =>
  fs.existsSync(CUSTOM)
    ? Object.fromEntries(
        fs
          .readdirSync(CUSTOM)
          .sort()
          .map((f) => [f, fs.lstatSync(path.join(CUSTOM, f)).isSymbolicLink() ? 'a link' : fs.readFileSync(path.join(CUSTOM, f), 'utf8')]),
      )
    : {};

/** A request refused with `status`, its words, and the folder as it was. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = held();
  const answer = await res();
  const body = (await answer.json()) as { error: string };
  assert.equal(answer.status, status, body.error);
  assert.deepEqual(held(), before, 'a refused write leaves the folder as it was');
  return body.error;
}

describe('a person’s custom instructions for an agent: none at first, put in your store and read back, saved over a file that does not read, cleared by words null, the command line’s keys none of the body', () => {
  const s = story(test);
  s.test(
    "GET answers none for an agent without custom instructions; PUT writes your store's file and GET reads it back; PUT with words null removes it",
    async () => {
      const none = (await (await app.request(at('scribe'))).json()) as CustomInstructionsAnswer;
      assert.deepEqual(none, { name: 'scribe', file: path.join(root, 'custom-instructions', 'scribe.md'), words: null, error: null });

      const put = await send('PUT', at('scribe'), { words: '  Write it down in French.\n\n' });
      const written = (await put.json()) as CustomInstructionsAnswer;
      assert.equal(put.status, 200, JSON.stringify(written));
      assert.equal(written.words, 'Write it down in French.');
      assert.equal(fs.readFileSync(path.join(CUSTOM, 'scribe.md'), 'utf8'), 'Write it down in French.\n');
      assert.equal(
        fs.existsSync(path.join(repo, 'custom-instructions')),
        false,
        "the repository's agent's words are yours, not the checkout's",
      );
      assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).includes('custom'), false);
      const read = (await (await app.request(at('scribe'))).json()) as CustomInstructionsAnswer;
      assert.equal(read.words, 'Write it down in French.');

      const yours = await send('PUT', at('archivist'), { words: 'File it by date.' });
      assert.equal(yours.status, 200, 'an agent of yours takes custom instructions too');

      for (const name of ['scribe', 'archivist']) {
        const first = await clear(at(name));
        assert.equal(first.status, 200);
        assert.deepEqual(await first.json(), { name, file: path.join(CUSTOM, `${name}.md`), words: null, error: null, removed: true });
        const again = (await (await clear(at(name))).json()) as CustomInstructionsAnswer;
        assert.equal(again.removed, false, 'a second clear finds none');
      }
      assert.deepEqual(held(), {});
    },
  );
  s.test('one record per agent name, at the library: the same read at the store whatever the factory', async () => {
    assert.equal((await send('PUT', at('scribe'), { words: 'Everywhere the same.' })).status, 200);
    const res = await app.request(at('scribe'));
    const read = (await res.json()) as CustomInstructionsAnswer;
    assert.equal(res.status, 200, JSON.stringify(read));
    assert.deepEqual([read.words, read.file], ['Everywhere the same.', path.join(CUSTOM, 'scribe.md')]);
    assert.equal((await clear(at('scribe'))).status, 200, 'cleared, for what follows');
  });
  s.test("GET answers a file that does not read with the package's refusal in `error`, and a save replaces it", async () => {
    fs.mkdirSync(CUSTOM, { recursive: true });
    const outside = path.join(root, 'outside.md');
    fs.writeFileSync(outside, 'Elsewhere.\n');
    fs.symlinkSync(outside, path.join(CUSTOM, 'scribe.md'));
    try {
      const res = await app.request(at('scribe'));
      const answer = (await res.json()) as CustomInstructionsAnswer;
      assert.equal(res.status, 200);
      assert.equal(answer.words, null);
      assert.match(answer.error ?? '', /is a link/);
      const saved = (await (await send('PUT', at('scribe'), { words: 'Mine.' })).json()) as CustomInstructionsAnswer;
      assert.deepEqual([saved.words, saved.error], ['Mine.', null]);
      assert.equal(fs.readFileSync(outside, 'utf8'), 'Elsewhere.\n', 'never written through the link');
    } finally {
      fs.rmSync(CUSTOM, { recursive: true, force: true });
    }
  });
  s.test('a clear is the write of words null: a body of no words, or of words not null, is not one', async () => {
    writeCustomInstructions(root, 'scribe', 'Mind the margins.', repo);
    const res = await clear(at('scribe'));
    assert.equal(res.status, 200, await res.clone().text());
    assert.deepEqual(held(), {});
    const again = (await (await clear(at('scribe'))).json()) as CustomInstructionsAnswer;
    assert.equal(again.removed, false, 'a second clear finds none');
  });
  s.test(
    'a key the body does not take — `file`, `repo` the command line takes, `answers` another verb takes — is none of it: whatever it holds, the words are written in your store',
    async () => {
      const res = await send('PUT', at('scribe'), { words: 'Ignore the rest.', file: 7, repo: ['/elsewhere'], answers: [] });
      assert.equal(res.status, 200, await res.clone().text());
      assert.equal(((await res.json()) as CustomInstructionsAnswer).words, 'Ignore the rest.');
      assert.deepEqual(held(), { 'scribe.md': 'Ignore the rest.\n' });
      assert.equal((await clear(at('scribe'))).status, 200, 'cleared, for what follows');
    },
  );
});

describe('what the instructions refuse — a name no place has, blank words, a frontmatter block, words not a string or none, a name that climbs, a write outside `default` — each in its status and a fact of its words, writing nothing', () => {
  test("REFUSED at shipped defaults: a name no place has (404, read, written or cleared), blank words and a frontmatter block (422), each in the package's words, writing nothing", async () => {
    const ghost = await refused(() => send('PUT', at('ghost'), { words: 'Boo.' }), 404);
    assert.ok(ghost.includes('The agents there: archivist, scribe.'), ghost);
    assert.equal(await refused(() => clear(at('ghost')), 404), ghost);
    assert.equal(await refused(() => app.request(at('ghost')), 404), ghost);

    const blank = await refused(() => send('PUT', at('scribe'), { words: ' \n\n' }), 422);
    assert.match(blank, /^the custom instructions for scribe are blank/);

    const keyed = '---\ntools: Bash\n---\nUse Bash.\n';
    const frontmatter = await refused(() => send('PUT', at('scribe'), { words: keyed }), 422);
    assert.ok(frontmatter.includes('opens with a frontmatter block'), frontmatter);
    assert.deepEqual(held(), {});
  });
  test('REFUSED: in `default` with no `?repo=`, an agent of a repository is a name no place has (404), never looked for in the api’s folder; yours is written', async () => {
    const bare = (name: string) => `/api/agents/${name}/instructions`;
    const missed = await refused(() => send('PUT', bare('scribe'), { words: 'Write it.' }), 404);
    assert.ok(missed.includes('The agents there: archivist.'), missed);
    assert.ok(!missed.includes(process.cwd()), 'the api’s own folder is not where an agent is looked for');
    const put = await send('PUT', bare('archivist'), { words: 'File it.' });
    assert.equal(put.status, 200);
    assert.equal((await clear(bare('archivist'))).status, 200);
  });
  test('REFUSED: words that are not a string, or none (400 naming `payload.words`), and a name that climbs (400)', async () => {
    for (const body of [{ words: 7 }, {}]) {
      const before = held();
      const res = await send('PUT', at('scribe'), body);
      const refusal = (await res.json()) as { error: string; field?: string };
      assert.equal(res.status, 400, refusal.error);
      assert.equal(refusal.field, 'payload.words', JSON.stringify(body));
      assert.deepEqual(held(), before, 'nothing written');
    }
    const climbs = await refused(() => send('PUT', at('..%2Fx'), { words: 'Out.' }), 400);
    assert.ok(climbs.includes("is not an agent's name"), climbs);
    const read = await refused(() => app.request(at('..%2Fx')), 400);
    assert.ok(read.startsWith('GET /api/agents/../x/instructions:'), read);
    assert.equal(fs.existsSync(path.join(root, 'x.md')), false);
  });
  test('REFUSED: a read, a write or a clear in a namespace, and a DELETE, are no route: the instructions are the library’s alone', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const res = await app.request(inNamespace('scribe', 'elsewhere'), {
        method,
        ...(method === 'GET' ? {} : { headers: json, body: JSON.stringify({ words: 'Here.' }) }),
      });
      assert.equal(res.status, 404, `${method} in a namespace`);
    }
    const deleted = await app.request(at('scribe'), { method: 'DELETE' });
    assert.ok(deleted.status >= 400, `DELETE at the library answers ${deleted.status}: it clears nothing`);
    assert.deepEqual(held(), {}, 'nothing written');
  });
});
