/**
 * The writes `apply`, `delete` and `copy` send to the objects that took one in their place — a subscription, an agent of the person's
 * library and its copy — each answered and read back, then refused where it must be: an agent that exists written with no version, and
 * a name no file holds copied.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../app.ts';

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body?: unknown) =>
  app.request(url, { method, headers: json, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

describe("a person's library agent is made by a PUT with no version, rewritten at the version it was read at, and copied from a file by name", () => {
  const s = story(test);
  const spec = { description: 'Carries notes.', body: 'Carry it.' };
  s.test(
    'a PUT of a name nothing holds makes the agent; a PUT of it again with no version is refused, and at its version is written',
    async () => {
      const made = await send('PUT', '/api/agents/courier', { metadata: {}, spec });
      assert.equal(made.status, 200, await made.clone().text());
      const object = (await made.json()) as { metadata: { resourceVersion: string } };
      const blind = await send('PUT', '/api/agents/courier', { metadata: {}, spec: { ...spec, description: 'Carries more.' } });
      assert.ok([409, 422].includes(blind.status), `a rewrite with no version is refused: ${blind.status}`);
      const seen = await send('PUT', '/api/agents/courier', {
        metadata: { resourceVersion: object.metadata.resourceVersion },
        spec: { ...spec, description: 'Carries more.' },
      });
      assert.equal(seen.status, 200, await seen.clone().text());
      assert.match(fs.readFileSync(path.join(root, 'workflows', 'agents', 'courier.md'), 'utf8'), /Carries more\./);
    },
  );
  s.test('a DELETE of it at its version removes the file; its copy from a file that is not there is a 404 and writes nothing', async () => {
    const read = (await (await send('GET', '/api/agents/courier')).json()) as { metadata: { resourceVersion: string } };
    const gone = await send('DELETE', `/api/agents/courier?resourceVersion=${read.metadata.resourceVersion}`);
    assert.equal(gone.status, 200, await gone.clone().text());
    assert.equal(fs.existsSync(path.join(root, 'workflows', 'agents', 'courier.md')), false);
    const copy = await send('POST', '/api/agents/nobody/copy', {
      file: path.join(scratch('nemia-api-whole-copy-'), 'agents', 'nobody.md'),
    });
    assert.equal(copy.status, 404, await copy.clone().text());
    assert.equal(fs.existsSync(path.join(root, 'workflows', 'agents', 'nobody.md')), false);
  });
});
