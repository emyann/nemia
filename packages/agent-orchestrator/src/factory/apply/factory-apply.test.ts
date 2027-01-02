/**
 * What a write of a Factory changes of its hires, volumes, template and the keys its template writes (`factoryApplyRefusal`), one table
 * each, a row per comparison: the laws of `contracts/factory-apply.contract.ts` hold the judgement over booleans, and these rows hold
 * what makes each true. And the settings a manifest writes those keys from (`settingsWriting`), which the refusal names.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { factoryApplyRefusal } from './factory-apply.ts';
import { settingsWriting } from './template-keys.ts';

type Held = Parameters<typeof factoryApplyRefusal>[1];

const served = {
  hires: { 'make/code': 'implementer' },
  volumes: [
    { path: '/srv/a', readOnly: false, name: 'a' },
    { path: '/srv/b', readOnly: true, name: 'b', origin: 'git@github.com:you/b.git' },
  ],
  template: { source: 'sdlc', version: '1.0.0', params: { x: 'y' } },
  labelValues: { work: ['fix', 'docs'], area: ['cli'] },
  firstWorkflow: 'make',
} as unknown as Held;

/** The fields refused of a write of `was` with `change` laid over it. */
const fieldsOf = (change: Record<string, unknown>, was = served) => {
  const refusal = factoryApplyRefusal(was, { ...was, ...change }, {});
  return refusal === null || refusal.kind === 'NotFound' ? [] : refusal.fields;
};

describe('a write that changes a held field is Invalid, naming it', () => {
  const rows: ReadonlyArray<readonly [string, Record<string, unknown>, readonly string[]]> = [
    ['nothing changed', {}, []],
    ['a hire changed', { hires: { 'make/code': 'reviewer' } }, ['hires']],
    ['a hire added', { hires: { 'make/code': 'implementer', 'make/plan': 'planner' } }, ['hires']],
    ['the volumes reordered', { volumes: [...served.volumes].reverse() }, ['volumes']],
    ['a volume mark changed', { volumes: [{ ...served.volumes[0], readOnly: true }, served.volumes[1]] }, ['volumes']],
    [
      'a volume origin changed',
      { volumes: [served.volumes[0], { ...served.volumes[1], origin: 'git@github.com:you/c.git' }] },
      ['volumes'],
    ],
    ['the template version changed', { template: { ...served.template, version: '2.0.0' } }, ['template']],
    ['a setting changed, which a person edits', { settings: { x: 'z' } }, []],
    ['the label values in another order of keys', { labelValues: { area: ['cli'], work: ['fix', 'docs'] } }, []],
    ['a label value added', { labelValues: { work: ['fix', 'docs', 'feature'], area: ['cli'] } }, ['labelValues']],
    ['a label key left out', { labelValues: { work: ['fix', 'docs'] } }, ['labelValues']],
    ['no required label, written as an empty list', { requiredLabels: [] }, []],
    ['a required label added', { requiredLabels: ['work'] }, ['requiredLabels']],
    ['another first workflow', { firstWorkflow: 'mend' }, ['firstWorkflow']],
    ['the first workflow left out', { firstWorkflow: undefined }, ['firstWorkflow']],
    ['the template taken off', { template: undefined }, ['template']],
    ['several at once, in the order a refusal names them', { template: undefined, hires: {} }, ['hires', 'template']],
  ];
  for (const [what, change, fields] of rows) test(what, () => assert.deepEqual(fieldsOf(change), fields));
});

test('a factory made from no template keeps its label values, required labels and first workflow itself, and a write changes them', () => {
  const { template: _template, ...handMade } = served;
  assert.deepEqual(fieldsOf({ labelValues: { work: ['fix'] }, requiredLabels: ['work'], firstWorkflow: 'mend' }, handMade), []);
});

test('a factory the store does not hold is NotFound', () => {
  assert.equal(factoryApplyRefusal(null, served, {})?.kind, 'NotFound');
});

test('the settings a manifest writes its keys from: each once, and none for a key written whole or not at all', () => {
  const manifest = {
    labelValues: '${{ settings.work }} area=cli ${{ settings.more }} ${{ settings.work }}',
    requiredLabels: 'work area',
  };
  assert.deepEqual(settingsWriting(manifest), { labelValues: ['work', 'more'] });
});
