/**
 * A factory's volume's switches on the board (`PUT /api/namespaces/<factory>/volumes/<name>`, factory/parts/volumes.ts, over
 * `nemia apply -f volume.yaml`): a story of a switch set and then the other, each answered as the Volume read again with the file
 * written; and what a write refuses — in a scratch store whose factory is filed with the package's own verbs. Every write is read
 * back from the factory's file, and every refusal leaves it as it was.
 */
import { config, root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { addFactory, recordText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../../app.ts';

const notes = path.join(scratch('nemia-api-volumes-'), 'notes');
fs.mkdirSync(notes);
addFactory({ name: 'mill', volumes: [`${notes}:ro`] });

const RECORD = '/registry/factories/mill';
const VOLUME = '/api/namespaces/mill/volumes/notes';

type Volume = import('objects').Volume;

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown) =>
  app.request(url, { method, headers: json, body: typeof body === 'string' ? body : JSON.stringify(body) });

/** The volumes the factory's file holds. */
const stored = () => (JSON.parse(recordText(root, RECORD) ?? '') as { volumes?: Array<Record<string, unknown>> }).volumes;

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** A request refused with `status`, the factory's file left as it was: its words. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = recordText(root, RECORD) ?? '';
  const answer = await res();
  const body = (await answer.json()) as { error: string };
  assert.equal(answer.status, status, body.error);
  assert.equal(recordText(root, RECORD) ?? '', before, 'a refused request leaves the factory as it was');
  return body.error;
}

/** A Volume's write: the whole spec, as a person applies it, its folder and mark kept and the switches given. */
const written = (spec: Record<string, unknown>) => ({ metadata: {}, spec: { path: notes, readOnly: true, ...spec } });

describe("a person turns a volume's CLAUDE.md on, then its skills off, by writing the Volume whole", () => {
  const s = story(test);
  s.test('a PUT sets the switch given, answered as the Volume with the file written, and a GET reads the same', async () => {
    const volume = await answered<Volume>(send('PUT', VOLUME, written({ claudeMd: true })));
    assert.deepEqual([volume.kind, volume.spec.path, volume.spec.readOnly, volume.spec.claudeMd], ['Volume', notes, true, true]);
    assert.equal(volume.written?.file, RECORD);
    assert.deepEqual(stored(), [{ path: notes, readOnly: true, name: 'notes', claudeMd: true }]);
    const { written: _written, ...read } = volume;
    assert.deepEqual(await answered<Volume>(app.request(VOLUME)), read, 'got as the write answered it, but for what it wrote');
  });
  s.test('a second PUT of the other switch, the first given again, keeps both', async () => {
    const volume = await answered<Volume>(send('PUT', VOLUME, written({ claudeMd: true, skills: false })));
    assert.deepEqual([volume.spec.claudeMd, volume.spec.skills], [true, false]);
    assert.deepEqual(stored(), [{ path: notes, readOnly: true, name: 'notes', claudeMd: true, skills: false }]);
  });
});

describe("REFUSED: what a volume's write refuses, the factory file as it was", () => {
  test('a switch that is no boolean is a 400', async () => {
    await refused(() => send('PUT', VOLUME, written({ claudeMd: 'on' })), 400);
  });
  test('a new volume named other than its folder gives is a 422, naming the name to write', async () => {
    await refused(
      () => send('PUT', '/api/namespaces/mill/volumes/docs', written({ path: path.join(path.dirname(notes), 'elsewhere') })),
      422,
    );
  });
  test('the default factory is a 409', async () => {
    await refused(() => send('PUT', '/api/namespaces/default/volumes/notes', written({ claudeMd: true })), 409);
  });
  test('a namespace that is no factory name is a 422, and one no factory has a 404', async () => {
    await refused(() => send('PUT', '/api/namespaces/Not_A_Name/volumes/notes', written({ claudeMd: true })), 422);
    await refused(() => send('PUT', '/api/namespaces/gone/volumes/notes', written({ claudeMd: true })), 404);
  });
});

/** A git repository with one commit: a place whose root the git place answers, so a writable volume of it can be trusted. */
const gitRepo = (prefix: string) => {
  const repo = scratch(prefix);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
  return repo;
};

/** The folders Claude Code trusts in the harness's scratch `.claude.json`. */
const trusted = () => {
  const file = path.join(config, '.claude.json');
  if (!fs.existsSync(file)) return [];
  const projects = (JSON.parse(fs.readFileSync(file, 'utf8')) as { projects?: Record<string, { hasTrustDialogAccepted?: boolean }> })
    .projects;
  return Object.entries(projects ?? {}).flatMap(([folder, p]) => (p.hasTrustDialogAccepted === true ? [folder] : []));
};

describe('a writable volume made by a PUT is trusted for Claude Code, unless the request says noTrust', () => {
  const trusting = gitRepo('nemia-api-volumes-trust-');
  const untrusting = gitRepo('nemia-api-volumes-untrust-');
  addFactory({ name: 'forge', volumes: [`${notes}:ro`] });
  const putAt = (folder: string, query = '') =>
    app.request(`/api/namespaces/forge/volumes/${path.basename(folder).toLowerCase()}${query}`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ metadata: {}, spec: { path: folder, readOnly: false } }),
    });
  test('with noTrust=true its folder is left untrusted, and without it the folder is trusted', async () => {
    await answered<Volume>(putAt(untrusting, '?noTrust=true'));
    assert.equal(
      trusted().some((f) => fs.realpathSync(f) === fs.realpathSync(untrusting)),
      false,
    );
    await answered<Volume>(putAt(trusting));
    assert.equal(
      trusted().some((f) => fs.realpathSync(f) === fs.realpathSync(trusting)),
      true,
    );
  });
});

describe('REFUSED: a name that is not the one the add stores the volume under, the volume taken back', () => {
  test('a name with a suffix the add does not give is a 422, and the factory holds the volumes it held', async () => {
    const other = path.join(scratch('nemia-api-volumes-taken-'), 'unique');
    fs.mkdirSync(other);
    const held = () => (JSON.parse(recordText(root, '/registry/factories/forge') ?? '') as { volumes: unknown[] }).volumes;
    const before = held();
    const answer = await app.request('/api/namespaces/forge/volumes/unique-2', {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ metadata: {}, spec: { path: other, readOnly: true } }),
    });
    assert.equal(answer.status, 422, await answer.text());
    assert.deepEqual(held(), before, 'the volume added is taken back');
  });
});
