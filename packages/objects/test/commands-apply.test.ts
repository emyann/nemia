import assert from 'node:assert';
import { test } from 'vitest';
import { APPLY_WORDS, CommandRefused, parseArgv } from '../src/index.ts';

test('apply reads its file, namespace, --no-trust and --dry-run by one spec', () => {
  assert.deepEqual(parseArgv(APPLY_WORDS.spec, ['-f', 'x', '--dry-run']), { file: 'x', dryRun: 'All' });
  assert.deepEqual(parseArgv(APPLY_WORDS.spec, ['--filename', 'x', '-n', 'acme', '--no-trust']), {
    file: 'x',
    namespace: 'acme',
    noTrust: true,
  });
});

test('REFUSED: a file left out, given twice, or a stray word is a usage refusal', () => {
  for (const argv of [['-f'], ['-f', 'a', '-f', 'b'], ['-f', 'a', '--filename', 'b'], ['-f', 'a', 'stray'], ['-f', 'a', '--nope']])
    assert.throws(() => parseArgv(APPLY_WORDS.spec, argv), CommandRefused, argv.join(' '));
});
