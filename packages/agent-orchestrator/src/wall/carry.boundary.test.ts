/**
 * What a person types off the carry's one line (`carryWords`), in a real shell: a command of several lines, quoted into one, writes what
 * its own lines would.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { carryWords, wallServed } from './wall.ts';

test('a command of several lines is typed whole from the one line of the carry', () => {
  const written = path.join(scratch('wf-wall-lines-'), 'profile');
  const command = `tee ${written} <<'EOF' && echo loaded\nabi <abi/4.0>,\n\n  it's 100% \\n $HOME\nEOF`;
  const said = carryWords(
    wallServed({ kind: 'missing', why: 'no wall here.', fixes: [{ message: 'write the profile', command }] }, undefined),
  );
  assert.ok(!said.includes('\n'), said);
  const typed = /`([^`]+)`/.exec(said)?.[1] ?? '';
  assert.match(execFileSync('sh', ['-c', typed], { encoding: 'utf8' }), /^loaded$/m);
  assert.equal(fs.readFileSync(written, 'utf8'), "abi <abi/4.0>,\n\n  it's 100% \\n $HOME\n");
});
