/**
 * When the landing's programs write a condition the api already serves (`sdlc/carried/condition.ts`): `write` run in a process of its own,
 * a stub `nemia` first on its PATH recording what it was given. What is due is `writeDue`'s, proved by
 * `contracts/ci-write.contract.ts`; here is only that the fixes served are compared with the fixes to write, blind to their keys' order,
 * and that the fixes reach `nemia condition` whole. Its subject is a spawned command: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Remedy } from 'objects';
import { scratch } from 'test-kit/scratch';
import { MENDS, mended } from '../sdlc/carried/remedies.ts';
import { SDLC } from './template.ts';

const STUB = `#!${process.execPath}
require('node:fs').appendFileSync(process.env.NEMIA_LOG, JSON.stringify(process.argv.slice(2)) + '\\n');
`;

const AT = { id: 'r-1', step: 'land', tried: 1 };
const SAID = {
  status: 'False',
  reason: 'NotOwn',
  message: '#7 is a draft.',
  unblock: 'person',
  remedies: mended(AT, MENDS.draft({ number: 7, url: 'https://github.com/o/r/pull/7' })),
};

/** The calls of `nemia` that `write` makes of `SAID` where the api serves `was`. */
function calls(was: object | undefined) {
  const bin = scratch('wf-condition-bin-');
  const log = path.join(bin, 'log.jsonl');
  fs.writeFileSync(path.join(bin, 'nemia'), STUB, { mode: 0o755 });
  const code =
    `import { write } from ${JSON.stringify(pathToFileURL(path.join(SDLC, 'carried', 'condition.ts')).href)};` +
    `const [at, was, said] = JSON.parse(process.argv[1]); write('land', at, 'landed', was ?? undefined, said);`;
  const ran = spawnSync(process.execPath, ['--input-type=module', '--eval', code, JSON.stringify([AT, was ?? null, SAID])], {
    env: { PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`, NEMIA_LOG: log },
    encoding: 'utf8',
  });
  assert.equal(ran.status, 0, ran.stderr);
  return fs.existsSync(log)
    ? fs
        .readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as string[])
    : [];
}

/** The fixes of `SAID` as a store may give them back, the keys of each turned round. */
const turned = SAID.remedies.map((one) => Object.fromEntries(Object.entries(one).reverse()));

test('a word served already with the same fixes, their keys in any order, is not written again; with other fixes, or with none, it is', () => {
  const was = { ...SAID, subject: null, link: null };
  assert.deepEqual(calls({ ...was, remedies: turned }), []);
  for (const served of [undefined, { ...was, remedies: turned.slice(1) }, { ...was, remedies: undefined }]) {
    const [argv, ...more] = calls(served);
    assert.deepEqual(more, []);
    assert.deepEqual(JSON.parse(argv?.[argv.indexOf('--remedies') + 1] ?? '') as Remedy[], SAID.remedies);
  }
});
