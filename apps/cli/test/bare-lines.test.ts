/**
 * What `nemia bare` prints (`bareLines`): of a machine that cannot wall, why, each command that mends it and the one that lets sessions run
 * with no wall; of a store a person allowed, who, since when and why, and the command that takes it back.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Wall } from 'objects';
import { bareLines } from '../src/commands/runs/bare.ts';

const MISSING: Wall = {
  state: 'missing',
  message: 'no wall here',
  fixes: [{ message: 'install the wall', command: 'install-the-wall' }],
  bare: null,
};
const ANN = { at: '2026-12-01T00:00:00.000Z', by: 'ann', why: 'a spare machine' };
const text = (wall: Wall) => bareLines(wall).join('\n');

test('a machine that cannot wall: why, the commands that mend it, and the one that allows bare', () => {
  assert.ok(text(MISSING).includes(MISSING.message), 'why, beside the commands');
  assert.ok(text(MISSING).includes('install-the-wall'));
  assert.ok(text(MISSING).includes('nemia bare allow'));
  assert.ok(text({ ...MISSING, fixes: [] }).includes(MISSING.message), 'with no command to type, what is wrong');
});

test('a command of several lines keeps each from the margin, with nothing after its last', () => {
  const command = "tee profile <<'EOF'\nallow\nEOF";
  assert.ok(`${text({ ...MISSING, fixes: [{ message: 'write the profile', command }] })}\n`.includes(`\n${command}\n`));
});

test('allowed: who, since when and why, and the command that takes it back, never the one that allows it', () => {
  const said = text({ ...MISSING, bare: ANN });
  for (const word of [ANN.at, ANN.by, ANN.why, 'nemia bare off']) assert.ok(said.includes(word), word);
  assert.ok(!said.includes('nemia bare allow'));
});

test('a machine that walls says so on one line, and beside it a word that changes nothing there', () => {
  const walls: Wall = { state: 'walls', message: 'it walls', fixes: [], bare: null };
  assert.equal(bareLines(walls).length, 1);
  assert.ok(text({ ...walls, bare: ANN }).includes('nemia bare off'));
});
