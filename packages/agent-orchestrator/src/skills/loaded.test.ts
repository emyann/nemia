import assert from 'node:assert';
import { describe, test } from 'vitest';
import { loadedRowsOf, namesIn, skillOriginOf, skillReadsOf, unloadedNamedOf, unloadedSaid } from './loaded.ts';

describe('namesIn', () => {
  test('a whole word in any case names a skill', () => {
    assert.deepStrictEqual(namesIn('should we use effect.pipe() here', ['effect', 'look']), ['effect']);
    assert.deepStrictEqual(namesIn('Use Effect', ['effect']), ['effect']);
  });
  test('a longer word, or a name joined by a dash, an underscore or a letter, names none', () => {
    assert.deepStrictEqual(namesIn('effect-ts, sideeffect, effects, effect_x', ['effect']), []);
  });
  test('a name said twice is named once', () => {
    assert.deepStrictEqual(namesIn('git and git', ['git']), ['git']);
  });
});

describe('skillReadsOf', () => {
  test('a relative SKILL.md is read from the folder the session started in', () => {
    assert.deepStrictEqual(skillReadsOf(['.claude/skills/x/SKILL.md'], '/w'), [{ skill: 'x', file: '/w/.claude/skills/x/SKILL.md' }]);
  });
  test('an absolute path is kept, and a file not named SKILL.md is not a read', () => {
    assert.deepStrictEqual(skillReadsOf(['/a/y/SKILL.md', 'src/x.ts', '/a/y/README.md'], '/w'), [{ skill: 'y', file: '/a/y/SKILL.md' }]);
  });
  test('a relative path with no folder to read it from is left out', () => {
    assert.deepStrictEqual(skillReadsOf(['y/SKILL.md'], undefined), []);
  });
});

test('unloadedSaid names each skill', () => {
  assert.ok(unloadedSaid(['tsverify', 'look']).includes('tsverify, look'));
});

describe('loadedRowsOf', () => {
  test('a skill loaded by the tool and read by path in one try is one row, by the tool; another try keeps its own', () => {
    const read = [{ skill: 'look', file: '/a/look/SKILL.md' }];
    assert.deepStrictEqual(
      loadedRowsOf([
        { try: 1, tool: ['look', 'look'], read },
        { try: 2, tool: [], read: [...read, ...read] },
      ]),
      [
        { try: 1, skill: 'look', by: 'tool', file: null },
        { try: 2, skill: 'look', by: 'path', file: '/a/look/SKILL.md' },
      ],
    );
  });
});

describe('skillOriginOf', () => {
  const roots = [
    { path: '/r/', heldIn: 'repository' as const },
    { path: '/r/vendor/', heldIn: 'shared' as const },
  ];
  test('the deepest place that holds the file says where it is held, none known where no place holds it', () => {
    assert.strictEqual(skillOriginOf('/r/vendor/x/SKILL.md', roots), 'shared');
    assert.strictEqual(skillOriginOf('/r/.claude/skills/x/SKILL.md', roots), 'repository');
    assert.strictEqual(skillOriginOf('/elsewhere/x/SKILL.md', roots), null);
  });
  test("a repository's file beneath its node_modules is its dependencies'", () => {
    assert.strictEqual(skillOriginOf('/r/node_modules/p/skills/x/SKILL.md', roots), 'dependency');
  });
});

describe('unloadedNamedOf', () => {
  test('a skill named, offered and not loaded is said once; one loaded or not offered is not', () => {
    assert.deepStrictEqual(unloadedNamedOf(['a', 'a', 'b', 'c'], ['a', 'b'], ['b']), ['a']);
  });
});
