/**
 * REGATED, the run the runs page writes for itself and takes back, as a pass of the run controller lists it at each moment of both. The
 * board reads the lines of each finished run it lists (`runLinesQuery`), so a pass that lists REGATED finished just before its record
 * goes is a row whose lines answer 404. Written record last and taken back record first, no pass lists it finished. No browser, so
 * `npm test` runs it: each pass is the e2e's own (`statusPass`), over a store of the test's.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { afterAll, test } from 'vitest';
import { REGATED, regatedFiles, regatedJournalsDropped, takeBackRegated, writeRegated } from './e2e/seed.ts';
import { listedState, setApiEnv, setStore, statusPass } from './e2e/world.ts';
import { scratch } from 'test-kit/scratch';

afterAll(() => {
  setStore(undefined);
  setApiEnv({});
});

/** REGATED written into a store of its own, served by nothing, as the runs page writes it into the worker's: answers the store's root. */
function regatedStore(name: string) {
  const root = scratch(`e2e-regated-${name}-`);
  setStore(root);
  setApiEnv({ ...process.env, WF_ROOT: root, OTEL_EXPORTER_OTLP_ENDPOINT: '', NEMIA_BIND: '', WF_EXPOSED: '', WF_SERVED_NAMES: '' });
  writeRegated(root, Date.now());
  return root;
}

/** The state a pass of the run controller taken now lists REGATED in, null for none. */
function passedState() {
  statusPass();
  return listedState(REGATED.id);
}

test('written record last, REGATED is listed as a run not finished: it waits at its second gate', () => {
  regatedStore('written');
  const state = passedState();
  assert.notEqual(state, null, 'a pass lists REGATED once it is written');
  assert.notEqual(state, 'finished', 'REGATED waits on a person: its card is drawn, and no finished row asks its lines');
});

test('taken back files first, a pass between lists REGATED finished, whose record goes next: the row the runs page read a 404 for', () => {
  const root = regatedStore('files-first');
  assert.notEqual(passedState(), 'finished');
  for (const file of regatedFiles(root)) fs.rmSync(file, { recursive: true, force: true });
  regatedJournalsDropped(root);
  assert.equal(passedState(), 'finished', 'its journals gone and its record there, a pass judges it finished');
});

test('taken back record first, no pass taken while it goes or after lists REGATED, and none of its files is left', async () => {
  const root = regatedStore('record-first');
  assert.notEqual(passedState(), 'finished');
  const listed: (string | null)[] = [];
  await takeBackRegated(root, async () => {
    listed.push(passedState());
  });
  listed.push(passedState());
  assert.deepEqual(listed, [null, null], 'no pass lists REGATED once its record is gone, its files there or not');
  assert.deepEqual(
    regatedFiles(root).filter((file) => fs.existsSync(file)),
    [],
    'every file of REGATED is taken back',
  );
});
