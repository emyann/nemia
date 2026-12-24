/**
 * What a person reads before the first upgrade onto a release that walls its sessions (`carryWords`): one line, since the older release
 * that runs the upgrade prints the last line of this one's carry alone, whole (`lastLineFrom`), holding the machine's own commands and
 * then each command of the way on with no wall, in the order they are typed. The three decisions are proved (`contracts/bare.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { lastLineFrom } from '../release/release.store.ts';
import { ALLOW_LINE, carryWords, wallHeld, wallServed } from './wall.ts';

test('the carry says, in one line an upgrade hands on whole, what to install and then each command in its order', () => {
  const why = 'no wall here.';
  const said = carryWords(
    wallServed({ kind: 'missing', why, fixes: [{ message: 'install the wall', command: 'install-the-wall' }] }, undefined),
  );
  const log = path.join(scratch('wf-wall-words-'), 'build.log');
  fs.writeFileSync(log, `carrying the harnesses\n${said}\n`);
  assert.equal(lastLineFrom(log, 0), said);
  const at = ['install-the-wall', 'nemia pause', 'nemia upgrade', ALLOW_LINE, 'nemia resume'].map((command) => said.indexOf(command));
  assert.ok(!at.includes(-1), said);
  assert.deepEqual(
    at,
    [...at].sort((a, b) => a - b),
  );
});

test('a command of several lines is pointed at, never cut, where a refusal and a run say it in one line', () => {
  const fix = { message: 'write the profile', command: "tee profile <<'EOF'\nallow\nEOF" };
  const wall = wallServed({ kind: 'missing', why: 'no wall here.', fixes: [fix] }, undefined);
  for (const said of [carryWords(wall), wallHeld(wall).fix]) {
    assert.ok(!said.includes('\n'), said);
    assert.ok(said.includes('nemia bare`'), said);
  }
});
