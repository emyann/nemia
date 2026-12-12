/**
 * A card's labels read (`labelsRead`, `workflows/stats-review/cards.ts`), the pure function its check runs before it holds them to the
 * factory's own label settings: one row per label that is refused and per one that reads. Which labels a factory takes is
 * `cardLabelsVerdict`'s, proved by `contracts/card-labels.contract.ts`, and driven whole in `stats-review-cards.boundary.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { labelsRead } from '../workflows/stats-review/cards.ts';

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
