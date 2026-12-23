/**
 * A 5 MB picture handed to a card through the MCP port, whole: the api listening on a port of its own, the tool `upload_link` called, the
 * command line it answers run by a real shell with its path filled in, and `inbox_attach` naming the File that curl printed. Its digest is
 * the one an ordinary upload of the same bytes is answered, with a bearer, as `nemia` sends it. And a factory's export saved by the
 * command line `factory_export` answers; the same line run again, its link spent, fails and leaves no file. A boundary test: only a server
 * and curl show that the command works as it is answered.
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
import { addFactory, testPlace } from 'agent-orchestrator/testing';
import { Api, type FactoryExport, type FileObject } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';
import { called } from './port.ts';
import { portTools } from './tools.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const BEARER = { authorization: `Bearer ${PERSON_TOKEN}` };

/** What `use` does with the api listening on a port of its own: its address, and a tool's answer to the person. */
async function listening(
  use: (at: { base: string; tool: (name: string, args: Record<string, unknown>) => Promise<unknown> }) => Promise<void>,
) {
  const app = appOver(engine(), stand());
  const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' });
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const tool = async (name: string, args: Record<string, unknown>) => {
      const found = portTools(TABLE, CLI_VERBS, Api).find((t) => t.name === name);
      assert.ok(found?.kind === 'link', name);
      const from = new Request(`${base}/mcp`, { method: 'POST', headers: BEARER });
      const result = await called(found, args, from, { fetch: (r) => fetch(r) });
      assert.notEqual(result.isError, true, JSON.stringify(result.content));
      return result.structuredContent;
    };
    await use({ base, tool });
  } finally {
    server.close();
  }
}

/** `command` run by a real shell, `to` in its path's place. */
const run = (command: string, to: string) => promisify(execFile)('/bin/sh', ['-c', command.replace('<path>', to)]);

test("a factory's export is saved by the command line factory_export answers; REFUSED: the same line again leaves no file", () =>
  listening(async ({ tool }) => {
    addFactory({ name: 'shop', volumes: [`${scratch('nemia-api-export-link-')}:rw`] });
    const { command } = (await tool('factory_export', { name: 'shop' })) as { command: string };
    const folder = scratch('nemia-api-export-saved-');
    const saved = path.join(folder, 'the shop.json');
    await run(command, saved);
    const kept = JSON.parse(fs.readFileSync(saved, 'utf8')) as FactoryExport;
    assert.ok(kept.file.length > 0 && kept.folder.archive !== undefined, 'the file saved is the export');
    const again = path.join(folder, 'again.json');
    await assert.rejects(run(command, again));
    assert.equal(fs.existsSync(again), false);
  }));

test('a 5 MB picture sent by the command line upload_link answers is attached to a card, its digest an ordinary upload’s', () =>
  listening(async ({ base, tool }) => {
    const bytes = crypto.randomBytes(5_000_000);
    const picture = path.join(scratch('nemia-api-upload-link-'), 'a picture.png');
    fs.writeFileSync(picture, bytes);

    const { command } = (await tool('upload_link', { namespace: 'default' })) as { command: string };
    const { stdout } = await run(command, picture);
    const file = JSON.parse(stdout) as FileObject;

    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/png' }), 'a picture.png');
    const ordinary = await fetch(`${base}/api/namespaces/default/files`, { method: 'POST', headers: BEARER, body: form });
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
  }));
