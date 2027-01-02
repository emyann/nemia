/** A template's settings given values: typed as declared, a default filling a gap, every wrong `--set` refused at once by name. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { overlaid, resolveSettings, substitute } from './index.ts';
import { SettingError } from '../../setting/setting.ts';

const DECLARED = {
  model: { type: 'string', description: 'the model', default: 'sonnet' },
  budget: { type: 'number', description: 'dollars a step' },
  gated: { type: 'boolean', description: 'whether ship waits', default: false },
} as const;

const OFFERED = {
  kept: { type: 'string', description: 'the skills kept', default: '' },
  window: { type: 'number', description: 'the days read' },
} as const;

describe("a template's settings given values: typed, defaulted, substituted, and every wrong one refused", () => {
  test('each setting takes its --set typed as declared, the last of a key winning, and its default where none gives it', () => {
    assert.deepEqual(resolveSettings(DECLARED, ['budget=7', 'gated=true', 'budget=8'], {}), {
      settings: { budget: 8, gated: true, model: 'sonnet' },
      refusals: [],
    });
    assert.deepEqual(resolveSettings(DECLARED, ['budget=1', 'model=a=b'], {}).settings.model, 'a=b');
  });
  test('a key not declared, a value of the wrong type, a --set with no key and a required setting not given are refused, every one', () => {
    const refused = (sets: string[]) => resolveSettings(DECLARED, sets, {}).refusals.map(({ key, why, word }) => ({ key, why, word }));
    assert.deepEqual(refused(['colour=red', 'gated=yes', '=3', 'model']), [
      { key: 'colour', why: 'Undeclared', word: 'colour=red' },
      { key: '', why: 'Malformed', word: '=3' },
      { key: '', why: 'Malformed', word: 'model' },
      { key: 'budget', why: 'Unset', word: undefined },
      { key: 'gated', why: 'Mistyped', word: 'gated=yes' },
    ]);
    for (const word of ['budget=lots', 'budget=']) assert.deepEqual(refused([word]), [{ key: 'budget', why: 'Mistyped', word }]);
  });
  test('a value a setting does not list is refused with those it takes, and one it lists is held', () => {
    const shift = {
      type: 'string',
      description: 'when the floor works',
      default: 'Day',
      oneOf: ['Day', 'Night'].map((word) => ({ const: word, description: word })),
    } as const;
    assert.deepEqual(resolveSettings({ shift }, ['shift=Night'], {}), { settings: { shift: 'Night' }, refusals: [] });
    const refusals = resolveSettings({ shift }, ['shift=Dusk'], {}).refusals;
    assert.deepEqual(
      refusals.map(({ key, why, word, values }) => ({ key, why, word, values })),
      [{ key: 'shift', why: 'Unlisted', word: 'shift=Dusk', values: ['Day', 'Night'] }],
    );
  });
  test('a setting refused carries its type, its description and the names declared, for a way out of it', () => {
    const [gone] = resolveSettings(DECLARED, ['colour=red'], {}, ['colour']).refusals;
    assert.deepEqual([gone?.key, gone?.why, gone?.message.includes('gone')], ['colour', 'Undeclared', true]);
    const [unknown, unset] = resolveSettings(DECLARED, ['colour=red'], {}).refusals;
    assert.deepEqual(unknown.declared, ['budget', 'gated', 'model']);
    assert.deepEqual([unset.type, unset.description], ['number', 'dollars a step']);
  });
  test('a setting only an offered workflow declares is resolved where given, and absent where not', () => {
    assert.deepEqual(resolveSettings({}, ['kept=tidy'], OFFERED), { settings: { kept: 'tidy' }, refusals: [] });
    assert.deepEqual(resolveSettings({}, [], OFFERED), { settings: {}, refusals: [] });
  });
  describe("a factory's held settings under the --set words: those the template declares kept, the others dropped by name", () => {
    const rows: { name: string; held: Record<string, string | number | boolean>; sets: string[]; words: string[]; dropped: string[] }[] = [
      { name: 'a held key the template declares is kept', held: { budget: 7 }, sets: [], words: ['budget=7'], dropped: [] },
      {
        name: 'a held key it does not declare is dropped and named',
        held: { budget: 7, check: 'npm test' },
        sets: [],
        words: ['budget=7'],
        dropped: ['check'],
      },
      {
        name: 'the --set words come after the held ones',
        held: { budget: 7 },
        sets: ['budget=9'],
        words: ['budget=7', 'budget=9'],
        dropped: [],
      },
      { name: 'nothing held gives the --set words alone', held: {}, sets: ['gated=true'], words: ['gated=true'], dropped: [] },
      {
        name: 'the dropped are named sorted',
        held: { zeta: 1, alpha: 2, model: 'opus' },
        sets: [],
        words: ['model=opus'],
        dropped: ['alpha', 'zeta'],
      },
    ];
    for (const row of rows)
      test(row.name, () => {
        assert.deepEqual(overlaid(DECLARED, row.held, row.sets, {}), { sets: row.words, dropped: row.dropped });
      });
    test('a held key only an offered workflow declares is kept', () => {
      assert.deepEqual(overlaid(DECLARED, { kept: 'tidy' }, [], OFFERED), { sets: ['kept=tidy'], dropped: [] });
    });
    test('a --set wins over the value held for its key', () => {
      assert.equal(resolveSettings(DECLARED, overlaid(DECLARED, { budget: 7 }, ['budget=9'], {}).sets, {}).settings.budget, 9);
    });
  });
  test('a ${{ settings.<name> }} inside a string is written with its value, at any depth', () => {
    const held = { n: 3, c: 'gate', a: 'one', b: false };
    const declared = {
      n: { type: 'number', description: 'n' },
      c: { type: 'string', description: 'c' },
      a: { type: 'string', description: 'a' },
      b: { type: 'boolean', description: 'b' },
    } as const;
    assert.deepEqual(substitute({ a: 'x ${{ settings.n }} y' }, declared, held), { a: 'x 3 y' });
    assert.deepEqual(substitute({ a: [{ b: ['go --check ${{ settings.c }}'] }] }, declared, held), { a: [{ b: ['go --check gate'] }] });
    assert.equal(substitute('${{ settings.a }}-${{settings.b}}', declared, held), 'one-false');
  });
  test("a shell's $VAR and ${VAR}, and words that only look like an expression, are left as they are", () => {
    const shell = '$WF_RUN ${HOME} ${{ HOME }} ${{ settings.a-b }} {{ settings.n }}';
    assert.deepEqual(substitute({ a: shell }, {}, {}), { a: shell });
  });
  test('a setting the manifest does not declare is refused, in a string at any depth', () => {
    assert.throws(
      () => substitute({ a: ['${{ settings.m }}'] }, {}, { n: 3 }),
      (err: SettingError) => err instanceof SettingError && err.reason === 'FieldValueNotFound' && err.field === 'settings.m',
    );
  });
});
