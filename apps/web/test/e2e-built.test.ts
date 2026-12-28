/**
 * When the e2e takes `dist/` as built (e2e/built.ts): only where its stamp is the fingerprint of the sources as they stand, which a
 * change to a file of the board, of `objects` or of `ui` moves and a change to a test, or another checkout of the same files, does not;
 * and a build handed to the run that is another's is refused. No browser, so `npm test` runs it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import { scratch } from 'test-kit/scratch';
import { BuildRefused, type BuildRefusal, inputsOf, stamp, takes } from './e2e/built.ts';

/** A repository with a board, built, `objects` and `ui`: its root and the board's folder. */
function repository() {
  const repo = scratch('nemia-e2e-built-');
  const web = path.join(repo, 'apps', 'web');
  for (const [file, text] of [
    ['apps/web/src/main.tsx', 'a'],
    ['apps/web/test/e2e/pages/030-quota.ts', 'a'],
    ['apps/web/dist/index.html', 'a'],
    ['packages/objects/src/index.ts', 'a'],
    ['packages/ui/src/ds/index.ts', 'a'],
    ['packages/ui/styles/meanings.css', 'a'],
    ['package-lock.json', '{}'],
    ['tsconfig.base.json', '{}'],
  ]) {
    fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    fs.writeFileSync(path.join(repo, file), text);
  }
  return { repo, web };
}

test('a build stamped with its sources is current, until a file of the board, of objects or of ui changes; a test or dist/ changes nothing', () => {
  const { repo, web } = repository();
  const built = inputsOf(web, repo);
  assert.equal(takes(web, built, false), false, 'no stamp: nobody says what dist/ was built from');
  stamp(web, built);
  assert.equal(takes(web, inputsOf(web, repo), false), true);
  fs.writeFileSync(path.join(web, 'test', 'e2e', 'pages', '030-quota.ts'), 'longer');
  assert.equal(takes(web, inputsOf(web, repo), false), true, 'a page of the e2e is not built');
  for (const file of [
    'apps/web/src/main.tsx',
    'packages/objects/src/index.ts',
    'packages/ui/src/ds/index.ts',
    'packages/ui/styles/meanings.css',
    'package-lock.json',
    'tsconfig.base.json',
  ]) {
    const kept = fs.readFileSync(path.join(repo, file), 'utf8');
    fs.writeFileSync(path.join(repo, file), `${kept} and more`);
    assert.equal(takes(web, inputsOf(web, repo), false), false, file);
    stamp(web, inputsOf(web, repo));
  }
});

test('a stamped build carried to another checkout of the same files is taken there, whatever the times of its files', () => {
  const { repo, web } = repository();
  stamp(web, inputsOf(web, repo));
  const other = path.join(scratch('nemia-e2e-handed-'), 'repo');
  fs.cpSync(repo, other, { recursive: true });
  const old = new Date('2020-01-01T00:00:00Z');
  for (const file of ['apps/web/src/main.tsx', 'packages/ui/src/ds/index.ts']) fs.utimesSync(path.join(other, file), old, old);
  const there = path.join(other, 'apps', 'web');
  assert.equal(takes(there, inputsOf(there, other), true), true);
});

test('REFUSED: a build handed over that is not there, has no stamp or is of other sources, each of which a run left to itself builds again', () => {
  for (const [reason, plant] of [
    ['NoBuild', (web: string) => fs.rmSync(path.join(web, 'dist', 'index.html'))],
    ['NoStamp', (web: string) => fs.rmSync(path.join(web, 'dist', '.e2e-built'))],
    ['OtherSources', (web: string) => fs.writeFileSync(path.join(web, 'src', 'main.tsx'), 'b')],
  ] satisfies [BuildRefusal, (web: string) => void][]) {
    const { repo, web } = repository();
    stamp(web, inputsOf(web, repo));
    plant(web);
    const now = inputsOf(web, repo);
    assert.throws(
      () => takes(web, now, true),
      (e: unknown) => e instanceof BuildRefused && e.reason === reason,
      reason,
    );
    assert.equal(takes(web, now, false), false, reason);
  }
});
