/**
 * Rule 6 of `docs/architecture.md`: the run engine never imports packaging by value. The groups are data (`groups.ts`); the rule is a pure
 * function over a map of each file's value imports, run first on planted sources it must refuse, then on the package with no baseline.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { importsIn, resolved } from 'test-kit/imports';
import { files, REPO } from 'test-kit/repo';
import { PACKAGING, REACHES_PACKAGING } from './groups.ts';

const PKG = path.join(import.meta.dirname, '..');
const ROOT = path.relative(REPO, PKG).split(path.sep).join('/');

type Group = 'packaging' | 'allowed' | 'engine';

const matches = (file: string, entry: string) => file.startsWith(entry);

/** The entry that would list `file`: its folder under `src` or `bin`, or the file itself where it sits directly in one. */
const entryFor = (file: string) => {
  const parts = file.split('/');
  return parts.length > 2 ? `${parts.slice(0, 2).join('/')}/` : file;
};

/** The group of `file`: the longest matching entry wins, and no match is the engine. */
function groupOf(file: string, packaging: readonly string[], allowed: readonly string[]) {
  const best = (list: readonly string[]) => Math.max(-1, ...list.filter((e) => matches(file, e)).map((e) => e.length));
  const p = best(packaging);
  const a = best(allowed);
  if (p < 0 && a < 0) return 'engine' satisfies Group;
  return p > a ? ('packaging' satisfies Group) : ('allowed' satisfies Group);
}

/**
 * Each engine file whose value imports reach packaging, said with both ways out.
 * @param imports Each file of the package, from its root, with the paths its value imports resolve to.
 * @param packaging The packaging entries.
 * @param allowed The entries allowed to reach packaging.
 */
function packagingBreaks(imports: Readonly<Record<string, readonly string[]>>, packaging: readonly string[], allowed: readonly string[]) {
  const out: string[] = [];
  for (const [file, targets] of Object.entries(imports)) {
    if (groupOf(file, packaging, allowed) !== 'engine') continue;
    for (const t of targets)
      if (groupOf(t, packaging, allowed) === 'packaging')
        out.push(
          `${file} imports ${t}, which is packaging: move what it needs out of packaging into its own concept, or list ${entryFor(file)} in REACHES_PACKAGING in test/groups.ts with why`,
        );
  }
  return out;
}

const valueTargets = (file: string, text: string) =>
  importsIn(text)
    .filter((m) => !m.typeOnly)
    .flatMap((m) => resolved(file, m.spec) ?? []);

const PACK = ['src/archive/', 'src/skills/catalog'];
const ALLOW = ['src/command/'];

test('REFUSED: an engine file that imports packaging by value, whatever the form', () => {
  const one = (file: string, text: string) => packagingBreaks({ [file]: valueTargets(file, text) }, PACK, ALLOW);
  for (const text of [
    "import { x } from '../archive/archive.ts';",
    "export { x } from '../archive/archive.ts';",
    "const m = await import('../archive/archive.ts');",
  ])
    assert.equal(one('src/tick/advance.verb.ts', text).length, 1, text);
  assert.match(one('src/tick/advance.verb.ts', "import { x } from '../archive/archive.ts';")[0] ?? '', /advance\.verb\.ts.*archive\.ts/);
  assert.equal(one('src/zzz/x.ts', "import { x } from '../archive/archive.ts';").length, 1);
  assert.equal(one('src/skills/skills.ts', "import { x } from './catalog.store.ts';").length, 1);
});

test('where a packaging entry and an allowed one both match, the longer wins, whichever list it is in', () => {
  const one = (text: string, packaging: string[], allowed: string[]) =>
    packagingBreaks({ 'src/inbox/inbox.store.ts': valueTargets('src/inbox/inbox.store.ts', text) }, packaging, allowed).length;
  const applied = "import { x } from '../factory/applied/applied.store.ts';";
  assert.equal(one(applied, ['src/factory/applied/'], ['src/factory/']), 1);
  assert.equal(one("import { x } from '../factory/factory.store.ts';", ['src/factory/applied/'], ['src/factory/']), 0);
  assert.equal(one(applied, ['src/factory/'], ['src/factory/applied/']), 0);
});

test('the entry a refusal says to list clears it, for a file in a folder and for one directly under src or bin', () => {
  for (const [file, entry] of [
    ['src/tick/advance.verb.ts', 'src/tick/'],
    ['src/run.ts', 'src/run.ts'],
    ['bin/nemia.ts', 'bin/nemia.ts'],
  ] as const) {
    const imports = { [file]: ['src/archive/archive.ts'] };
    const named = /\blist (\S+) in\b/.exec(packagingBreaks(imports, PACK, ALLOW)[0] ?? '')?.[1] ?? '';
    assert.equal(named, entry);
    assert.deepEqual(packagingBreaks(imports, PACK, [...ALLOW, named]), []);
  }
});

test('what is not a break: a type import, an allowed folder, and packaging reaching the engine', () => {
  const one = (file: string, text: string) => packagingBreaks({ [file]: valueTargets(file, text) }, PACK, ALLOW);
  assert.deepEqual(one('src/tick/advance.verb.ts', "import type { X } from '../archive/archive.ts';"), []);
  assert.deepEqual(one('src/command/commands.verb.ts', "import { x } from '../archive/archive.ts';"), []);
  assert.deepEqual(one('src/archive/archive.ts', "import { x } from '../tick/assess.ts';"), []);
});

const tracked = files()
  .filter((f) => f.startsWith(`${ROOT}/src/`) || f.startsWith(`${ROOT}/bin/`))
  .map((f) => f.slice(ROOT.length + 1))
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts') && fs.existsSync(path.join(PKG, f)));

test('the package: the run engine imports no packaging by value, with no baseline', () => {
  const imports = Object.fromEntries(tracked.map((f) => [f, valueTargets(f, fs.readFileSync(path.join(PKG, f), 'utf8'))]));
  assert.deepEqual(packagingBreaks(imports, PACKAGING, Object.keys(REACHES_PACKAGING)), []);
});

test('REFUSED: an entry that names no file of the package', () => {
  const stale = [...PACKAGING, ...Object.keys(REACHES_PACKAGING), 'src/nowhere/'].filter((e) => !tracked.some((f) => matches(f, e)));
  assert.deepEqual(stale, ['src/nowhere/']);
});

test('the engine folders are the engine, whatever a broad entry says', () => {
  for (const folder of ['tick', 'start', 'inbox', 'cancel', 'forget', 'folder', 'step', 'record'])
    assert.equal(groupOf(`src/${folder}/x.ts`, PACKAGING, Object.keys(REACHES_PACKAGING)), 'engine', folder);
});
