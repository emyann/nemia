/** `nemia-sdk build`, spawned as an author types it: the two files it writes, and the drift `--check` refuses. */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { readmeInto } from './readme.ts';

const BIN = path.join(import.meta.dirname, '../bin/nemia-sdk.ts');
const SDK = path.join(import.meta.dirname, '..');

const sdk = (cwd: string, ...words: string[]) => spawnSync(process.execPath, [BIN, ...words], { cwd, encoding: 'utf8' });

/** A folder of an author, with the README's programs, the package where npm puts it, and an add-on to build into. */
const author = () => {
  const dir = scratch('nemia-sdk-build-');
  readmeInto(dir);
  fs.mkdirSync(path.join(dir, 'node_modules/@nemia'), { recursive: true });
  fs.symlinkSync(SDK, path.join(dir, 'node_modules/@nemia/sdk'));
  fs.mkdirSync(path.join(dir, 'out'));
  fs.writeFileSync(path.join(dir, 'out/nemia.yaml'), 'spec:\n  settings:\n    region: { type: string }\n    webhook: { type: number }\n');
  return dir;
};

test('a program is built into two files, the same each time, and any change to a side is drift', () => {
  const dir = author();
  const line = ['build', 'preview.ts', '--to', 'out'];
  const bundle = path.join(dir, 'out/carried/preview.mjs');
  const document = path.join(dir, 'out/programs/preview/program.yaml');
  const check = () => sdk(dir, ...line, '--check').status;

  assert.equal(check(), 1, 'nothing is built yet');
  assert.ok(!fs.existsSync(bundle), 'a check writes nothing');
  const built = sdk(dir, ...line);
  assert.equal(built.status, 0, built.stderr);
  const [first, said] = [fs.readFileSync(bundle, 'utf8'), fs.readFileSync(document, 'utf8')];
  assert.deepEqual((yaml.load(said) as { spec: unknown }).spec, {
    run: 'node "$WF_CARRIED_FILES/preview.mjs"',
    writes: ['database-ready', 'database-gone'],
    duties: [
      { condition: 'database-ready', phase: 'setup' },
      { condition: 'database-gone', phase: 'teardown' },
    ],
    settings: ['region'],
  });
  assert.ok(!first.includes(dir), 'no folder of the machine that built it');
  assert.equal(check(), 0);
  assert.equal(sdk(dir, ...line).status, 0);
  assert.equal(fs.readFileSync(bundle, 'utf8'), first);

  fs.writeFileSync(document, said.replace('teardown', 'setup'));
  assert.equal(check(), 1, 'the document edited by hand');
  fs.writeFileSync(document, said);
  fs.appendFileSync(bundle, '// edited\n');
  assert.equal(check(), 1, 'the bundle edited by hand');
  fs.writeFileSync(bundle, first);
  const source = path.join(dir, 'preview.ts');
  fs.writeFileSync(source, fs.readFileSync(source, 'utf8').replace("'database-gone'", "'database-dropped'"));
  assert.equal(check(), 1, 'the hook changed in the source');
});

test('REFUSED: a setting of another type, a folder with no nemia.yaml, a file that exports no program, and a wrong line', () => {
  const dir = author();
  assert.equal(sdk(dir, 'build', 'teller.ts', '--to', 'out').status, 1, 'webhook is a number there');
  assert.equal(sdk(dir, 'build', 'preview.ts', '--to', '.').status, 1);
  fs.writeFileSync(path.join(dir, 'none.ts'), 'export default 1;\n');
  assert.equal(sdk(dir, 'build', 'none.ts', '--to', 'out').status, 1);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'out')), ['nemia.yaml'], 'a refused build writes nothing');
  assert.equal(sdk(dir, 'build', 'preview.ts').status, 2);
  assert.equal(sdk(dir, 'bundle', 'preview.ts', '--to', 'out').status, 2);
});
