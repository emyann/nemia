/**
 * A factory's volume's switches on the board (`PUT /api/namespaces/<factory>/volumes/<name>`, factory/parts/volumes.ts, over
 * `nemia apply -f volume.yaml`): a story of a switch set and then the other, each answered as the Volume read again with the file
 * written; and what a write refuses — in a scratch store whose factory is filed with the package's own verbs. Every write is read
 * back from the factory's file, and every refusal leaves it as it was.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { addFactory, recordText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { app } from '../../app.ts';
import type { Status } from 'objects';

const notes = path.join(scratch('nemia-api-volumes-'), 'notes');
fs.mkdirSync(notes);
addFactory({ name: 'mill', volumes: [`${notes}:ro`] });
addFactory({ name: 'forge', volumes: [`${notes}:ro`] });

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

/** A request refused with `status`, the factory's file left as it was: the Status it answered. */
async function refused(res: () => Response | Promise<Response>, status: number) {
  const before = recordText(root, RECORD) ?? '';
  const answer = await res();
  const body = (await answer.json()) as Status;
  assert.equal(answer.status, status, body.message);
  assert.equal(recordText(root, RECORD) ?? '', before, 'a refused request leaves the factory as it was');
  return body;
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
  s.test('a PUT giving dependencySkills stores them, and a PUT that does not give them keeps them', async () => {
    const paths = ['node_modules/*/skills/*', 'node_modules/@*/*/skills/*'];
    const volume = await answered<Volume>(send('PUT', VOLUME, written({ claudeMd: true, skills: false, dependencySkills: paths })));
    assert.deepEqual(volume.spec.dependencySkills, paths);
    assert.deepEqual(stored(), [{ path: notes, readOnly: true, name: 'notes', claudeMd: true, skills: false, dependencySkills: paths }]);
    const kept = await answered<Volume>(send('PUT', VOLUME, written({ claudeMd: true, skills: false })));
    assert.deepEqual(kept.spec.dependencySkills, paths, 'a setting not given is kept');
    const none = await answered<Volume>(send('PUT', VOLUME, written({ dependencySkills: [] })));
    assert.deepEqual(none.spec.dependencySkills, [], 'an empty list declares none');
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
  for (const bad of ['/abs', '../x', 'a/**', 'a\\b'])
    test(`the dependency skills path ${JSON.stringify(bad)} is a 422, and nothing is written`, async () => {
      await refused(() => send('PUT', VOLUME, written({ dependencySkills: [bad] })), 422);
    });
  test('the default factory is a 409', async () => {
    await refused(() => send('PUT', '/api/namespaces/default/volumes/notes', written({ claudeMd: true })), 409);
  });
  test('a namespace that is no factory name is a 422, and one no factory has a 404', async () => {
    await refused(() => send('PUT', '/api/namespaces/Not_A_Name/volumes/notes', written({ claudeMd: true })), 422);
    await refused(() => send('PUT', '/api/namespaces/gone/volumes/notes', written({ claudeMd: true })), 404);
  });
});

describe('REFUSED: a name that is not the one the add stores the volume under, refused before anything is written', () => {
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
    assert.deepEqual(held(), before, 'the factory holds the volumes it held');
  });
});
