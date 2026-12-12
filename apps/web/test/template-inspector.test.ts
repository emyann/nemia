/**
 * The two counts of the Template tab's settings list (src/lib/template-inspector/templateInspector.ts, `settingsShown`), which the
 * verifier cannot prove (contracts/template-inspector.contract.ts, `settingsCountedSpec`): each law run on the real function, over
 * every small template these words make, and the counts of one template written out.
 */
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { test } from 'vitest';
import { settingsCountedSpec, type SettingRead, type SettingsShow } from '../contracts/template-inspector.contract.ts';
import { settingsShown } from '../src/lib/template-inspector/templateInspector.ts';

const GROUPS = [null, 'models', 'gates'] as const;
const VALUES: readonly (readonly [string | null, string | null])[] = [
  [null, null],
  [null, 'x'],
  ['x', 'x'],
  ['y', 'x'],
  ['y', null],
];

const SHAPES = GROUPS.flatMap((group) => VALUES.map(([value, fallback]) => ({ group, value, fallback })));

/** Every template of `n` settings, each named by its place, from the shapes above. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
const templatesOf = (n: number): SettingRead[][] =>
  n === 0 ? [[]] : templatesOf(n - 1).flatMap((before) => SHAPES.map((shape) => [...before, { name: `s${n}`, ...shape }]));

const broken = (input: [readonly SettingRead[], SettingsShow]) =>
  Object.entries(settingsCountedSpec.ensures)
    .filter(
      ([, law]) =>
        !(holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean)({ input, output: settingsShown(...input) }),
    )
    .map(([name]) => name);

test("the counts' laws hold of every template of up to three settings, shown changed or all", () => {
  for (const n of [0, 1, 2, 3])
    for (const settings of templatesOf(n))
      for (const show of ['changed', 'all'] as const) assert.deepEqual(broken([settings, show]), [], JSON.stringify(settings));
});

test('a template counts its changed settings, and each heading those left at their default', () => {
  const settings: SettingRead[] = [
    { name: 'model', group: 'models', value: 'opus', fallback: 'sonnet' },
    { name: 'effort', group: 'models', value: null, fallback: 'high' },
    { name: 'budget', group: 'models', value: '5', fallback: '5' },
    { name: 'gate', group: 'gates', value: 'review', fallback: null },
    { name: 'retries', group: null, value: null, fallback: '2' },
  ];
  const all = settingsShown(settings, 'all');
  assert.equal(all.changed, 2);
  assert.deepEqual(
    all.groups.map((g) => [g.group, g.atDefault]),
    [
      ['models', 2],
      ['gates', 0],
      [null, 1],
    ],
  );
  assert.deepEqual(broken([settings, 'changed']), []);
});
