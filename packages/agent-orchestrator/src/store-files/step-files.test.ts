/**
 * What the run writes in a step's files folder (`step-files.store.ts`) where a step left something in the way: a link is never written
 * through, a copy made is left as it is, and an answer of before is not read as the next one's.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { RunId } from '../record/record.model.ts';
import { answerCleared, artifactFiles, closeoutHanded, fileCollected, requestWritten, stepFilesMade } from './step-files.store.ts';

const RUN = { id: RunId.read('r-1') };

/** A store whose step `make` has its files folder, a workspace beside it, and a file of someone else's. */
const placed = () => {
  const base = scratch('wf-step-files-');
  const [home, workspace] = [path.join(base, 'home'), path.join(base, 'workspace')];
  fs.mkdirSync(workspace);
  const theirs = path.join(base, 'theirs.md');
  fs.writeFileSync(theirs, 'theirs');
  return { home, workspace, theirs, dir: stepFilesMade(home, RUN, 'make') };
};

test('a link a step left at closeout.json is replaced by the closeout, never written through, and a closeout of before is written over', () => {
  const { home, theirs, dir } = placed();
  const file = path.join(dir, 'closeout.json');
  fs.symlinkSync(theirs, file);
  for (const said of ['first', 'second']) {
    closeoutHanded(home, RUN, 'make', said);
    assert.deepEqual([fs.lstatSync(file).isFile(), fs.readFileSync(file, 'utf8')], [true, said]);
  }
  assert.equal(fs.readFileSync(theirs, 'utf8'), 'theirs');
});

test('a file is collected with its times, and left as it is while its source has not changed', () => {
  const { home, workspace, dir } = placed();
  const source = path.join(workspace, 'a.md');
  fs.writeFileSync(source, 'one');
  const old = new Date('2026-01-01T00:00:00.000Z');
  fs.utimesSync(source, old, old);
  const collect = () => fileCollected(home, RUN, 'make', 'docs/a.md', source);
  assert.deepEqual([collect(), collect()], [true, false]);
  assert.equal(fs.statSync(path.join(dir, 'docs/a.md')).mtimeMs, old.getTime());
  fs.writeFileSync(source, 'two');
  assert.deepEqual([collect(), fs.readFileSync(path.join(dir, 'docs/a.md'), 'utf8')], [true, 'two']);
});

test('REFUSED: a copy through a link in the files folder, or over one', () => {
  const { home, workspace, theirs, dir } = placed();
  const source = path.join(workspace, 'a.md');
  fs.writeFileSync(source, 'mine');
  fs.symlinkSync(path.dirname(theirs), path.join(dir, 'out'));
  fs.symlinkSync(theirs, path.join(dir, 'a.md'));
  for (const rel of ['out/theirs.md', 'out/new.md', 'a.md']) assert.equal(fileCollected(home, RUN, 'make', rel, source), false, rel);
  assert.deepEqual([fs.readFileSync(theirs, 'utf8'), fs.existsSync(path.join(path.dirname(theirs), 'new.md'))], ['theirs', false]);
});

test('an answer of before is taken away, and none there is no error', () => {
  const { home, dir } = placed();
  requestWritten(home, RUN, 'make', 'answer.json', '{}');
  for (const _ of [1, 2]) answerCleared(home, RUN, 'make', 'answer.json');
  assert.deepEqual(fs.readdirSync(dir), []);
});

test("the files listed of a step's folder are its own at every level, never the closeout the run wrote there nor what a link leads to", () => {
  const { home, theirs, dir } = placed();
  closeoutHanded(home, RUN, 'make', 'done');
  fs.mkdirSync(path.join(dir, 'deep'));
  for (const name of ['b.md', path.join('deep', 'closeout.json')]) fs.writeFileSync(path.join(dir, name), 'four');
  fs.symlinkSync(theirs, path.join(dir, 'linked.md'));
  assert.deepEqual(artifactFiles(home, RUN, 'make'), [
    { path: path.join(dir, 'b.md'), bytes: 4 },
    { path: path.join(dir, 'deep', 'closeout.json'), bytes: 4 },
  ]);
});
