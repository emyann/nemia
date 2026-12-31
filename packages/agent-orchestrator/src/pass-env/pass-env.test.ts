/**
 * The names a run is let have, where no law reaches: each variable a builtin place's tools are found by, which the daemon sets on itself
 * as it starts (`toolsOnPath`), reaches every run, so a repository's toolchain is found there as it was in the daemon.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { builtinGitPlace } from '../place/builtin.verb.ts';
import { namesPassed } from './pass-env.ts';

test('every variable the builtin place sets for its tools is let through', () => {
  const set = Object.keys(builtinGitPlace.declared.toolsEnv ?? {});
  assert.ok(set.length > 0, 'the place sets one');
  const { passed } = namesPassed([]);
  assert.deepEqual(
    set.filter((name) => !passed.includes(name)),
    [],
    'add it to ownPassed (src/pass-env/pass-env.ts)',
  );
});
