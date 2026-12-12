/**
 * The line a setting row of the Template tab copies (`setLineOf`, src/lib/template-inspector/templateInspector.ts): the factory's
 * upgrade at the version it applied, the setting asked for and `--dry-run`. It builds a word the shell reads, which no law of
 * `contracts/template-inspector.contract.ts` states, so the shell itself reads it back here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setLineOf } from '../src/lib/template-inspector/templateInspector.ts';

/** The words the shell reads in `line`, one a line, as a command would be handed them. */
const argsOf = (line: string) =>
  execFileSync('sh', ['-c', `printf '%s\\n' ${line}`], { encoding: 'utf8' })
    .split('\n')
    .slice(0, -1);

test('a plain value is left unquoted, the line names --to and ends with --dry-run', () => {
  const line = setLineOf('nemia', '3.11.0', 'github', 'true');
  assert.equal(line.includes("'"), false);
  assert.deepEqual(argsOf(line), ['nemia', 'factory', 'upgrade', 'nemia', '--to', '3.11.0', '--set', 'github=true', '--dry-run']);
});

test('a value with a space, a dollar sign or a quote reaches the command whole', () => {
  for (const value of ['node a b.ts cut', '$HOME/x', "it's", 'a;b', '', 'two  spaces', '*']) {
    const args = argsOf(setLineOf('nemia', '3.11.0', 'k', value));
    assert.equal(args.at(-2), `k=${value}`, JSON.stringify(value));
    assert.equal(args.at(-1), '--dry-run');
  }
});
