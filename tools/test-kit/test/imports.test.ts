/**
 * The import scanners' reading of comments, proven on planted source: every workspace's layout and boundary tests read code through
 * `withoutComments`, so a comment it left would count as code, and code it blanked would pass every rule unread.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { importsIn, parsedJsonc, withoutComments } from 'test-kit/imports';

test('REFUSED: a comment, a line or a block, after code or alone, is blanked with its line breaks kept', () => {
  const text = "/**\n * import { a } from 'quoted';\n */\nimport b from 'real'; // import c from 'tail'\n/* d */ const e = 1;\n";
  const blank = withoutComments(text);
  assert.equal(blank.length, text.length, 'every column still counts');
  assert.equal(blank.split('\n').length, text.split('\n').length, 'every line still counts');
  assert.doesNotMatch(blank, /quoted|tail|\bd\b/);
  assert.deepEqual(
    importsIn(text).map((found) => found.spec),
    ['real'],
  );
});

test('a // in a string, a template or a pattern, and a /* in a pattern, is no comment and blanks nothing after it', () => {
  const kept = [
    "const at = 'https://example.com/a'; const after = 1;",
    'const glob = `src/*.ts ${dir} // kept`; const after = 1;',
    'const nested = `${ { a: `//` }.a }`; const after = 1;',
    'const pattern = /[/*]/g; const after = 1;',
    'const pattern = /\\/\\//; const after = 1;',
    'const half = a / b / c; const after = 1;',
  ];
  for (const line of kept) assert.equal(withoutComments(line), line, line);
});

test('a shebang line is no value and no comment: the pattern after it is read as a pattern, and only the tail comment is blanked', () => {
  const text = '#!/usr/bin/env node\nconst p = /[/*]/; // tail\n';
  assert.equal(withoutComments(text), '#!/usr/bin/env node\nconst p = /[/*]/;        \n');
});

test('a template with substitutions keeps its middle and tail parts, and a comment after it is blanked', () => {
  const text = 'const t = `${a} // kept ${b} // also kept`; // gone\n';
  assert.equal(withoutComments(text), 'const t = `${a} // kept ${b} // also kept`;        \n');
});

test('JSON with comments reads as the object it holds, a string that holds // kept, and a malformed text is refused', () => {
  const read = parsedJsonc('{\n  // a line\n  "files": ["apps/**"], /* a block */\n  "url": "https://example.com"\n}\n');
  assert.deepEqual(read, { files: ['apps/**'], url: 'https://example.com' });
  assert.throws(() => parsedJsonc('{ "a": 1, }'));
});

test('a / after each token that ends a value divides, and the comment after it is still blanked', () => {
  const ends = [
    'a',
    'this.#p',
    '1',
    '1n',
    "'s'",
    '/r/',
    '`t`',
    '`${x}`',
    '(1)',
    '[1]',
    '{}',
    'i++',
    'i--',
    'this',
    'super',
    'true',
    'false',
    'null',
  ];
  for (const end of ends) {
    const text = `const v = ${end} / 2; // tail\n`;
    assert.equal(withoutComments(text), `const v = ${end} / 2;        \n`, end);
  }
  assert.equal(withoutComments('const v = a\n/ 2; // tail\n'), 'const v = a\n/ 2;        \n');
});

test('a } that closes an object inside a template substitution does not end the substitution', () => {
  const text = 'const nested = `${ { a: `x` }.a }`; // tail\n';
  assert.equal(withoutComments(text), 'const nested = `${ { a: `x` }.a }`;        \n');
});

test('a comment inside a template substitution, after an object that closed in it, is blanked', () => {
  assert.equal(withoutComments('const t = `${ { a: 1 }.a /* gone */ }`;\n'), 'const t = `${ { a: 1 }.a            }`;\n');
});
