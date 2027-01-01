/**
 * Both sides of an upgrade's conflict as a person is offered them, through the merge itself: the text they compose at the five conflicts of
 * a real upgrade a person settled by hand (sdlc 22.0.0 to 22.2.2, `test/fixtures/upgrade-both`), where none is offered, and what the plan
 * says of one that is. Which side reworded the base is proved (`contracts/both-sides.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bothText, compose, mergeTrees, planLines, switchTrees } from './index.ts';

/** A tree of one text file. */
const tree = (text: string, at = 'a.md') => [{ path: at, bytes: Buffer.from(text) }];

/** The conflicts of one file's three sides, each with the text that takes both, or none where it is not offered. */
const offered = (base: string, ours: string, theirs: string) =>
  mergeTrees(tree(base), tree(ours), tree(theirs)).conflicts.map((c) => [c.at, c.both?.reworded, bothText(c)]);

/** One side of a real conflict, or the text the person approved for it. */
const real = (conflict: string, side: 'base' | 'ours' | 'theirs' | 'approved') =>
  fs.readFileSync(path.join(import.meta.dirname, '../../../test/fixtures/upgrade-both', `${conflict}.${side}.txt`), 'utf8');

/** The one conflict of a real conflict's sides. */
function realConflict(name: string) {
  const merge = mergeTrees(tree(real(name, 'base')), tree(real(name, 'ours')), tree(real(name, 'theirs')));
  const [conflict, ...others] = merge.conflicts;
  assert.ok(conflict !== undefined && others.length === 0, `${name} is one conflict`);
  return { merge, conflict };
}

describe('both sides of a conflict: the rewording in place of the base lines, inside the side that kept them', () => {
  test.for([
    ['build-implement', 'theirs'],
    ['quick-implement', 'theirs'],
    ['build-review', 'theirs'],
    ['quick-review', 'theirs'],
    ['build-design', 'ours'],
  ] as const)('%s composes exactly the text the person approved, and is asked until they choose', ([name, reworded]) => {
    const { merge, conflict } = realConflict(name);
    assert.deepEqual(conflict.both, { reworded });
    assert.equal(bothText(conflict), real(name, 'approved'));
    const waiting = compose(merge, {});
    assert.ok('pending' in waiting && waiting.pending.length === 1, 'never taken by itself');
    const chosen = compose(merge, { [conflict.at]: { text: bothText(conflict) ?? '' } });
    assert.ok('entries' in chosen);
    assert.equal(chosen.entries[0]?.bytes.toString(), real(name, 'approved'), 'kept as the text it composes, it merges as that text');
  });
  test('the rules, where the person kept their own side, are still asked', () => {
    const { merge } = realConflict('rules');
    assert.ok('pending' in compose(merge, {}));
  });
  test('the lines added on each side of the base stay around the rewording, and the last line of a file never joins the next', () => {
    assert.deepEqual(offered('b\n', 'x\nb\ny\n', 'B\n'), [['a.md:1-1', 'theirs', 'x\nB\ny\n']]);
    assert.deepEqual(offered('b\n', 'b\ny\n', 'B'), [['a.md:1-1', 'theirs', 'B\ny\n']]);
  });
  test.for([
    ['one side deleted the line', 'k\nb\nz\n', 'k\nb\ny\nz\n', 'k\nz\n'],
    ['both added text at one place', 'k\nz\n', 'k\nx\nz\n', 'k\ny\nz\n'],
    ['both reworded the line', 'k\nb\nz\n', 'k\nx\nz\n', 'k\ny\nz\n'],
    ['the side that kept the line holds it twice', 'b\n', 'b\nx\nb\n', 'B\n'],
    ['the base lines are kept apart', 'a\nb\n', 'a\nx\nb\n', 'B\n'],
  ] as const)('none is offered where %s', ([, base, ours, theirs]) => {
    assert.deepEqual(
      offered(base, ours, theirs).map(([, reworded, text]) => [reworded, text]),
      [[undefined, undefined]],
    );
  });
  test('none is offered for a frontmatter key, a key of factory.json, or a switch with no base', () => {
    const head = (lines: string) => `---\nkind: step\n${lines}---\n`;
    const keyed = mergeTrees(tree(head('k:\n  - a\n')), tree(head('k:\n  - a\n  - b\n')), tree(head('k:\n  - A\n')));
    const wired = ['dev', 'dev, more', 'other'].map((agent) => tree(JSON.stringify({ hires: { 'dev/a': agent } }), 'factory.json'));
    const [base = [], ours = [], theirs = []] = wired;
    for (const { conflicts } of [keyed, mergeTrees(base, ours, theirs), switchTrees(tree('b\ny\n'), tree('B\n'))]) {
      assert.ok(conflicts.length > 0);
      assert.deepEqual(
        conflicts.map((c) => [c.both, bothText(c)]),
        conflicts.map(() => [undefined, undefined]),
      );
    }
  });
  test('the plan says both is available, which side reworded the base and the rewording, and offers it on the line that resolves it', () => {
    const merge = mergeTrees(
      [...tree('b\n'), ...tree('b\n', 'c.md')],
      [...tree('b\ny\n'), ...tree('x\n', 'c.md')],
      [...tree('B\n'), ...tree('B\n', 'c.md')],
    );
    const lines = planLines('made', '1.0.0', '1.1.0', merge, { line: 'file it', digest: 'd', dropped: [] });
    const at = lines.findIndex((line) => line.includes('both is available'));
    assert.ok(lines[at]?.includes('the template reworded the base'), lines.join('\n'));
    assert.equal(lines[at + 1], '      | B');
    assert.equal(lines.filter((line) => line.includes('both is available')).length, 1, 'said of that conflict alone');
    assert.deepEqual(
      lines.filter((line) => line.includes('factory resolve')).map((line) => line.includes('--both')),
      [true, false],
    );
  });
});
