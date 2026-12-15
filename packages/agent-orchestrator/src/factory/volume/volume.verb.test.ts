/**
 * `nemia apply -f volume.yaml -n <factory>` (volume.verb.ts) on a store's factory of two read-only volumes, neither stored by
 * name: a switch given is
 * written, the other kept, the volume's folder, mark and the other volume unmoved, and the name it reads by stored; refused, and the file
 * unchanged, for a name it does not hold, for neither switch, for a switch neither on nor off, and on the default factory.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { scratch } from 'test-kit/scratch';
import { handled } from '../../../test/typed.ts';
import { addFactoryAt, factoryText, plantKey, readFactoryAt } from '../../../testing.ts';
import { factoryKey } from '../door/index.ts';
import type { Env } from '../../config/config.store.ts';
import { FACTORY_VOLUME_RM, FACTORY_VOLUME_SET } from './volume.verb.ts';

const ROOT = scratch('wf-volume-set-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const DATA = scratch('wf-volume-set-data-');
const NOTES = path.join(DATA, 'notes');
const DOCS = path.join(DATA, 'docs');
fs.mkdirSync(NOTES);
fs.mkdirSync(DOCS);
const { file } = addFactoryAt(ROOT, { name: 'mill', volumes: [`${NOTES}:ro`, `${DOCS}:ro`] });

/** `volume set` run as the api calls it, on this store. */
const set = (input: Record<string, unknown>) => handled(FACTORY_VOLUME_SET, input, { env: ENV });

/** The factory's volumes as its file holds them. */
const stored = () => readFactoryAt(ROOT, 'mill').volumes;

/** That `run` is refused with `tag`, its details naming the Volume `named` and holding `cause`, and leaves the factory's file as it was. */
async function refused(
  run: Promise<unknown>,
  tag: 'Invalid' | 'NotFound' | 'Conflict',
  named: string,
  cause?: { reason: string; field: string },
) {
  const before = factoryText(ROOT, 'mill');
  await assert.rejects(
    run,
    (err: Error & { _tag?: string; details?: unknown }) =>
      err._tag === tag &&
      isDeepStrictEqual(err.details, { kind: 'Volume', name: named, ...(cause === undefined ? {} : { causes: [cause] }) }),
  );
  assert.equal(factoryText(ROOT, 'mill'), before);
}

test('a switch given is written on the volume named, its name stored, its folder, its mark and the other volume as they read', async () => {
  const answered = await set({ factory: 'mill', volume: 'notes', claudeMd: true });
  assert.deepEqual(answered, { file, name: 'notes' });
  const notes = stored().find((v) => v.path === NOTES);
  assert.deepEqual(notes, { path: NOTES, readOnly: true, name: 'notes', claudeMd: true });
  assert.deepEqual(
    stored().find((v) => v.path === DOCS),
    { path: DOCS, readOnly: true, name: 'docs' },
    'the other volume as it read, its read name stored as an add stores every name',
  );
});

test('a second set of the other switch keeps the first', async () => {
  await set({ factory: 'mill', volume: 'notes', skills: false });
  assert.deepEqual(
    stored().find((v) => v.path === NOTES),
    { path: NOTES, readOnly: true, name: 'notes', claudeMd: true, skills: false },
  );
});

test('REFUSED, nothing written: a name the factory does not hold (NotFound, naming those it holds)', async () => {
  await refused(set({ factory: 'mill', volume: 'ghost', skills: false }), 'NotFound', 'ghost');
});

test('REFUSED, nothing written: neither switch, and a switch neither on nor off (Invalid, naming the flag)', async () => {
  await refused(set({ factory: 'mill', volume: 'notes' }), 'Invalid', 'notes', { reason: 'FieldValueRequired', field: 'spec.claudeMd' });
  await refused(set({ factory: 'mill', volume: 'notes', claudeMd: 'maybe' }), 'Invalid', 'notes', {
    reason: 'FieldValueInvalid',
    field: 'spec.claudeMd',
  });
});

test('REFUSED: the default factory, which keeps no volumes', async () => {
  await assert.rejects(set({ factory: 'default', volume: 'notes', claudeMd: true }), (err: Error & { _tag?: string }) =>
    ['Conflict', 'Invalid'].includes(err._tag ?? ''),
  );
});

test('REFUSED, nothing written: the removal of a volume the factory does not reach is NotFound, naming the Volume as it was asked', async () => {
  await refused(handled(FACTORY_VOLUME_RM, { factory: 'mill', path: '/nowhere' }, { env: ENV }), 'NotFound', '/nowhere');
});

test('REFUSED: the removal of a repository the wiring names for a workflow is a Conflict, whose users are those workflows', async () => {
  const repo = path.join(DATA, 'wired');
  fs.mkdirSync(repo);
  plantKey(
    ROOT,
    factoryKey('wired'),
    JSON.stringify({
      volumes: [{ path: repo, readOnly: false, name: 'wired' }],
      workflows: ['make'],
      workflowRepos: { make: 'wired' },
      hires: {},
    }),
  );
  await assert.rejects(
    handled(FACTORY_VOLUME_RM, { factory: 'wired', path: repo }, { env: ENV }),
    (err: Error & { _tag?: string; details?: unknown }) =>
      err._tag === 'Conflict' && isDeepStrictEqual(err.details, { kind: 'Volume', name: repo, users: ['make'] }),
  );
});
