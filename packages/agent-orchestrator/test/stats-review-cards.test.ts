/**
 * A card's labels read (`labelsRead`, `workflows/stats-review/cards.ts`), the pure function its check runs before it holds them to the
 * factory's own label settings: one row per label that is refused and per one that reads. Which labels a factory takes is
 * `cardLabelsVerdict`'s, proved by `contracts/card-labels.contract.ts` but for the laws of the label a refusal names
 * (`cardLabelsTestedSpec`, held below), and driven whole in `stats-review-cards.boundary.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { holds } from '@emyann/tsverify';
import { cardLabelsTestedSpec, type CardLabel, type FactoryLabels } from '../contracts/card-labels.contract.ts';
import { cardLabelsVerdict, labelsRead } from '../workflows/stats-review/cards.ts';

const rows: Array<{ name: string; labels: string[]; is: ReturnType<typeof labelsRead> }> = [
  { name: 'no labels read as none', labels: [], is: { kind: 'read', labels: [] } },
  {
    name: 'labels read by key and value',
    labels: ['work=fix', 'area=a'],
    is: {
      kind: 'read',
      labels: [
        { key: 'work', value: 'fix' },
        { key: 'area', value: 'a' },
      ],
    },
  },
  { name: 'a label with no = is refused, by its index', labels: ['work=fix', 'work'], is: { kind: 'unread', label: 1 } },
  { name: 'a label with no key is refused', labels: ['=fix'], is: { kind: 'unread', label: 0 } },
  { name: 'a label with no value is refused', labels: ['work='], is: { kind: 'unread', label: 0 } },
  { name: 'a key-removal edit is no label', labels: ['work-'], is: { kind: 'unread', label: 0 } },
  { name: 'a value with a space is refused', labels: ['work=a fix'], is: { kind: 'unread', label: 0 } },
  { name: 'a key past 63 characters is refused', labels: [`${'k'.repeat(64)}=v`], is: { kind: 'unread', label: 0 } },
  {
    name: 'a key of 63 characters reads',
    labels: [`${'k'.repeat(63)}=v`],
    is: { kind: 'read', labels: [{ key: 'k'.repeat(63), value: 'v' }] },
  },
  { name: 'a value ending in a dash is refused', labels: ['work=fix-'], is: { kind: 'unread', label: 0 } },
  {
    name: 'a key given twice still reads: the verdict refuses it',
    labels: ['work=fix', 'work=docs'],
    is: {
      kind: 'read',
      labels: [
        { key: 'work', value: 'fix' },
        { key: 'work', value: 'docs' },
      ],
    },
  },
];

for (const row of rows) test(`labelsRead: ${row.name}`, () => assert.deepEqual(labelsRead(row.labels), row.is));

const laws = Object.entries(cardLabelsTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);
const brokenBy = (labels: readonly CardLabel[], rules: FactoryLabels, output: unknown) =>
  laws.filter(([, law]) => !law({ input: [labels, rules], output })).map(([name]) => name);

const KEYS = ['work', 'area'];
const VALUES = ['fix', 'docs', 'other'];
const LABELS: CardLabel[] = KEYS.flatMap((key) => VALUES.map((value) => ({ key, value })));
const RULES: FactoryLabels[] = [
  { required: [], values: [] },
  { required: ['work'], values: [{ key: 'work', values: ['fix', 'docs'] }] },
  {
    required: [],
    values: [
      { key: 'work', values: ['fix'] },
      { key: 'area', values: ['docs', 'other'] },
    ],
  },
];

test('a refusal names a label of the card that is a repeat, unnamed or outside its key, for every small card and factory', () => {
  for (const rules of RULES)
    for (const first of LABELS)
      for (const second of [undefined, ...LABELS]) {
        const labels = second === undefined ? [first] : [first, second];
        assert.deepEqual(brokenBy(labels, rules, cardLabelsVerdict(labels, rules)), [], JSON.stringify([labels, rules]));
      }
});

test('each law of a refusal refuses the label it should not name', () => {
  const rules = RULES[1] as FactoryLabels;
  const labels = [{ key: 'work', value: 'fix' }];
  assert.deepEqual(brokenBy(labels, rules, { kind: 'refused', reason: 'value', label: 0 }), ['valueNamesAValueOutsideItsKey']);
  assert.deepEqual(brokenBy(labels, rules, { kind: 'refused', reason: 'twice', label: 0 }), ['twiceNamesARepeat']);
  assert.deepEqual(brokenBy(labels, rules, { kind: 'refused', reason: 'unnamed', label: 3 }), ['unnamedNamesAnUnnamedKey']);
});
