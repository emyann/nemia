/**
 * The ways out of a refusal as a person reads them (`src/again.ts`): the refused command said again as it was typed with what changes laid
 * over it, and a remedy the commands table does not take left out while the others stay. What a changed argument holds is a law
 * (`contracts/again-values.contract.ts`), and is not said again here.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { ACT_WORDS, againLine, againPicked, fixLines, parseArgv, type RefusalFix, refusalRemedies, START_WORDS } from 'objects';

const TYPED = ['./brief.md', '--input', 'a.png', '--input', 'b c.png', '--after', 'r-1', '--label', 'team=x', '--label', 'area=api'];

const typedStart = () => {
  const args = parseArgv(START_WORDS.spec, TYPED);
  assert.ok(args);
  return { command: 'start', args };
};

/** The one remedy of `fix` that may be served. */
const served = (fix: RefusalFix) => {
  const [remedy] = refusalRemedies(ACT_WORDS, [fix], 'dev');
  assert.ok(remedy !== undefined && 'acts' in remedy && remedy.again !== undefined);
  return remedy.again;
};

describe('a refused call said again', () => {
  const relabelled = served({
    name: 'Pick a team',
    again: { command: 'start', args: { label: { choice: ['team=core', 'team=board'] } }, was: { label: 'team=x' } },
  });

  test('the words typed stay, and the one refused is replaced where it stood', () => {
    assert.equal(
      againLine(ACT_WORDS, relabelled, typedStart()),
      "nemia start ./brief.md --after r-1 --input a.png --input 'b c.png' --label '<team=core|team=board>' --label area=api",
    );
  });

  test('where another command was typed, or none, it is the line it is served with', () => {
    const line = "nemia start '<brief>' --label '<team=core|team=board>'";
    assert.equal(againLine(ACT_WORDS, relabelled), line);
    assert.equal(againLine(ACT_WORDS, relabelled, { command: 'inbox add', args: { idea: 'an idea' } }), line);
  });

  test('what is picked is laid over what the call gave where its holder says it, else said alone', () => {
    const given = Object.fromEntries(Object.keys(relabelled.args).map((key) => [key, 'team=core']));
    assert.equal(
      againPicked(ACT_WORDS, relabelled, given, typedStart().args),
      "nemia start ./brief.md --after r-1 --input a.png --input 'b c.png' --label team=core --label area=api",
    );
    assert.equal(againPicked(ACT_WORDS, relabelled, given), "nemia start '<brief>' --label team=core");
  });

  test('a call that changes nothing is the one typed', () => {
    const same = served({ name: 'Start it again', again: { command: 'start', args: {} } });
    assert.equal(
      againLine(ACT_WORDS, same, typedStart()),
      "nemia start ./brief.md --after r-1 --input a.png --input 'b c.png' --label team=x --label area=api",
    );
  });
});

test('a remedy the table does not take is left out whole, and the others stay with their lines in order', () => {
  const again = { command: 'start', args: {} };
  const remedies = refusalRemedies(
    ACT_WORDS,
    [
      { name: 'No such command', acts: [{ command: 'begin', args: {} }], again },
      { name: 'No such argument', again: { command: 'start', args: { flow: { value: 'build' } } } },
      { name: 'No such command again', again: { command: 'begin', args: {} } },
      { name: 'Nothing to do' },
      { name: 'A choice of nothing', again: { command: 'start', args: { workflows: { choice: [] } } } },
      { name: 'x'.repeat(61), hint: 'A name past its form.' },
      { name: 'Trust the folder', acts: [{ command: 'factory trust', args: { factory: { value: 'dev' } } }], again },
      { name: 'Ask', hint: 'Ask who runs it.' },
    ],
    'dev',
  );
  assert.deepEqual(fixLines(ACT_WORDS, remedies, typedStart()), [
    '  Trust the folder  (recommended)',
    '    nemia factory trust dev',
    "    nemia start ./brief.md --after r-1 --input a.png --input 'b c.png' --label team=x --label area=api",
    '  Ask',
    '    Ask who runs it.',
  ]);
});
