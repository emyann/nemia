import assert from 'node:assert';
import { describe, test } from 'vitest';
import { declarationsOf, expressionsIn, settingsWritten, settingValue, SettingError } from './setting.ts';

const DECLARED = {
  github: { type: 'boolean', description: 'whether it lands on GitHub', default: true },
  name: { type: 'string', description: 'a word', default: 'hi' },
  n: { type: 'number', description: 'a count' },
} as const;

describe('the expression grammar', () => {
  const rows: ReadonlyArray<{
    say: string;
    text: string;
    held?: Record<string, string | number | boolean>;
    facts?: { repository: boolean };
    declared?: Record<string, { type: 'string'; description: string; default: string }>;
    out: string;
  }> = [
    { say: 'the fact factory.repository, inline', text: '${{ factory.repository }}', facts: { repository: true }, out: 'true' },
    { say: 'the fact in a case, true', text: "${{ case(factory.repository, 'git', 'folder') }}", facts: { repository: true }, out: 'git' },
    {
      say: 'the fact in a case, false',
      text: "${{ case(factory.repository, 'git', 'folder') }}",
      facts: { repository: false },
      out: 'folder',
    },
    {
      say: 'the fact in a block, false',
      text: 'a\n${{ if factory.repository }}\nT\n${{ else }}\nF\n${{ end }}\nb\n',
      facts: { repository: false },
      out: 'a\nF\nb\n',
    },
    {
      say: 'the fact left as written where no facts are given, as in a template render',
      text: "${{ case(factory.repository, 'git', 'folder') }}",
      out: "${{ case(factory.repository, 'git', 'folder') }}",
    },
    {
      say: 'a held setting named repository does not change the fact',
      text: '${{ factory.repository }} ${{ settings.repository }}',
      held: { repository: 'x' },
      facts: { repository: false },
      out: 'false x',
      declared: { repository: { type: 'string', description: 'a word', default: 'y' } },
    },
    { say: 'a plain expression', text: 'a ${{ settings.name }} b ${{settings.name}}', out: 'a hi b hi' },
    { say: 'the factory wins over the default', text: '${{ settings.name }}', held: { name: 'yo' }, out: 'yo' },
    { say: 'a number and a boolean as words', text: '${{ settings.n }} ${{ settings.github }}', held: { n: 3 }, out: '3 true' },
    { say: 'a case on true', text: "${{ case(settings.github, 'x', 'y') }}", out: 'x' },
    { say: 'a case on false', text: "${{ case( settings.github ,'x','y' ) }}", held: { github: false }, out: 'y' },
    { say: 'a block with an else, true', text: 'a\n${{ if settings.github }}\nT\n${{ else }}\nF\n${{ end }}\nb\n', out: 'a\nT\nb\n' },
    {
      say: 'a block with an else, false',
      text: 'a\n${{ if settings.github }}\nT\n${{ else }}\nF\n${{ end }}\nb\n',
      held: { github: false },
      out: 'a\nF\nb\n',
    },
    {
      say: 'a block with no else, false',
      text: 'a\n${{ if settings.github }}\nT\n${{ end }}\nb\n',
      held: { github: false },
      out: 'a\nb\n',
    },
    {
      say: 'an expression inside the chosen passage',
      text: '${{ if settings.github }}\nT ${{ settings.name }}\n${{ end }}',
      out: 'T hi\n',
    },
    {
      say: 'the retired spelling and a shell word left as they are',
      text: '${{ parameters.x }} ${HOME} $VAR ${{ workspace }}',
      out: '${{ parameters.x }} ${HOME} $VAR ${{ workspace }}',
    },
  ];
  for (const row of rows)
    test(row.say, () => {
      assert.equal(settingsWritten(row.text, { ...DECLARED, ...row.declared }, row.held, 'a page', row.facts), row.out);
    });

  for (const text of [
    'x ${{ if settings.github }} y\n${{ end }}\n',
    '${{ if settings.github }}\n${{ if settings.github }}\n${{ end }}\n${{ end }}\n',
    '${{ if settings.github }}\nnever closed\n',
    '${{ end }}\n',
    '${{ else }}\n',
  ])
    test(`a block that is not whole lines, nested or unclosed is refused: ${JSON.stringify(text)}`, () => {
      assert.throws(() => expressionsIn(text), SettingError);
    });

  test('an undeclared, a mistyped, an unset and a non-boolean read are each refused', () => {
    assert.throws(() => settingsWritten('${{ settings.nope }}', DECLARED, undefined, 'a page'), SettingError);
    assert.throws(() => settingsWritten('${{ settings.name }}', DECLARED, { name: 3 }, 'a page'), SettingError);
    assert.throws(() => settingsWritten('${{ settings.n }}', DECLARED, undefined, 'a page'), SettingError);
    assert.throws(() => settingsWritten("${{ case(settings.name, 'a', 'b') }}", DECLARED, undefined, 'a page'), SettingError);
    assert.throws(() => settingsWritten('${{ settings.toString }}', DECLARED, undefined, 'a page'), SettingError);
  });

  test('expressionsIn leaves the fact factory.repository out, which is no setting to declare', () => {
    assert.deepEqual(
      expressionsIn("${{ factory.repository }} ${{ case(factory.repository, 'a', 'b') }}\n${{ if factory.repository }}\nx\n${{ end }}"),
      [],
    );
  });

  test('expressionsIn finds the names a text reads, blocks and inline', () => {
    const found = expressionsIn("${{ settings.a }}\n${{ if settings.b }}\nx\n${{ end }}\n${{ case(settings.c, '1', '2') }}");
    assert.deepEqual(
      found.map((f) => f.name),
      ['a', 'b', 'c'],
    );
  });
});

describe('settingValue', () => {
  test('reads the factory, then the default', () => {
    assert.deepEqual(settingValue(DECLARED.name, 'x'), { kind: 'value', value: 'x' });
    assert.deepEqual(settingValue(DECLARED.name, undefined), { kind: 'value', value: 'hi' });
  });
});

describe('declarationsOf', () => {
  test('reads declarations and says what mends a bad one', () => {
    assert.equal(declarationsOf({ a: { type: 'string', description: 'x', default: 'y' } }, 'WORKFLOW.md').error, undefined);
    assert.notEqual(declarationsOf({ a: { type: 'text', description: 'x' } }, 'WORKFLOW.md').error, undefined);
    assert.notEqual(declarationsOf({ a: { type: 'string' } }, 'WORKFLOW.md').error, undefined);
    assert.notEqual(declarationsOf({ a: { type: 'string', description: 'x', default: 3 } }, 'WORKFLOW.md').error, undefined);
    assert.notEqual(declarationsOf([], 'WORKFLOW.md').error, undefined);
  });
  describe('the values a setting lists', () => {
    const one = { const: 'Day', description: 'Lit at six.' };
    const listing = (over: object) =>
      declarationsOf({ shift: { type: 'string', description: 'd', default: 'Day', oneOf: [one], ...over } }, 'WORKFLOW.md');
    test('are kept as written', () => {
      assert.deepEqual(listing({}).declared.shift?.oneOf, [one]);
    });
    const rows: readonly [say: string, over: object][] = [
      ['on a number', { type: 'number', default: 1 }],
      ['empty', { oneOf: [] }],
      ['no list', { oneOf: 'Day' }],
      ['one twice', { oneOf: [one, one] }],
      ['one with no description', { oneOf: [{ const: 'Day' }] }],
      ['a default it does not list', { default: 'Night' }],
    ];
    for (const [say, over] of rows)
      test(`refused: ${say}, naming the setting`, () => {
        assert.match(listing(over).error ?? '', /\bshift\b/);
      });
  });
  test('keeps the group a declaration names, and refuses one that is blank or no string, naming the setting', () => {
    const named = declarationsOf({ x: { type: 'string', description: 'd', group: 'G' } }, 'WORKFLOW.md');
    assert.equal(named.error, undefined);
    assert.equal(named.declared.x?.group, 'G');
    const none = declarationsOf({ x: { type: 'string', description: 'd' } }, 'WORKFLOW.md');
    assert.equal(Object.hasOwn(none.declared.x ?? {}, 'group'), false);
    for (const group of ['', '  ', 3]) {
      const refused = declarationsOf({ x: { type: 'string', description: 'd', group } }, 'WORKFLOW.md');
      assert.match(refused.error ?? '', /\bx\b/);
    }
  });
});
