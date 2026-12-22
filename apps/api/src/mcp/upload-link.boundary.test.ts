/**
 * A 5 MB picture handed to a card through the MCP port, whole: the api listening on a port of its own, the tool `upload_link` called, the
 * command line it answers run by a real shell with its path filled in, and `inbox_attach` naming the File that curl printed. Its digest is
 * the one an ordinary upload of the same bytes is answered, with a bearer, as `nemia` sends it. A boundary test: only a server and curl
 * show that the command works as it is answered.
 */
import { PERSON_TOKEN, root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { promisify } from 'node:util';
import { serve } from '@hono/node-server';
import { testEngine } from 'agent-runtime/testing';
import { CLI_VERBS, TABLE } from 'agent-orchestrator';
import { testPlace } from 'agent-orchestrator/testing';
import { Api, type FileObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';
import { called } from './port.ts';
import { portTools } from './tools.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

test('a 5 MB picture sent by the command line upload_link answers is attached to a card, its digest an ordinary upload’s', async () => {
  const app = appOver(engine(), stand());
  const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' });
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const bearer = { authorization: `Bearer ${PERSON_TOKEN}` };
    const tool = async (name: string, args: Record<string, unknown>) => {
      const found = portTools(TABLE, CLI_VERBS, Api).find((t) => t.name === name);
      assert.ok(found?.kind === 'link', name);
      const from = new Request(`${base}/mcp`, { method: 'POST', headers: bearer });
      const result = await called(found, args, from, { fetch: (r) => fetch(r) });
      assert.notEqual(result.isError, true, JSON.stringify(result.content));
      return result.structuredContent;
    };
    const bytes = crypto.randomBytes(5_000_000);
    const picture = path.join(scratch('nemia-api-upload-link-'), 'a picture.png');
    fs.writeFileSync(picture, bytes);

    const { command } = (await tool('upload_link', { namespace: 'default' })) as { command: string };
    const { stdout } = await promisify(execFile)('/bin/sh', ['-c', command.replace('<path>', picture)]);
    const file = JSON.parse(stdout) as FileObject;

    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/png' }), 'a picture.png');
    const ordinary = await fetch(`${base}/api/namespaces/default/files`, { method: 'POST', headers: bearer, body: form });
    const { digest, mediaType, name } = (await ordinary.json()) as FileObject;
    assert.deepEqual([file.digest, file.mediaType, file.name], [digest, mediaType, name]);

    fs.mkdirSync(path.join(root, 'inbox'), { recursive: true });
    fs.writeFileSync(path.join(root, 'inbox', 'large-picture.md'), 'Look at it.\n');
    const card = (await tool('inbox_attach', { namespace: 'default', name: 'large-picture', files: [{ file: file.id }] })) as {
      status: { files?: { file: string; name: string; kept: boolean }[] };
    };
    assert.deepEqual(
      card.status.files?.map((f) => [f.file, f.name, f.kept]),
      [[file.id, 'a picture.png', true]],
    );
  } finally {
    server.close();
  }
});
