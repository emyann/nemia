/**
 * A heap of known content, for the heap measure's snapshot reader: `node --expose-gc heap-planted.ts <file>` plants a registry of named
 * holders, then writes the snapshot to `<file>`. Under `planted`, four briefs of 8192 characters: three of one text, each built apart so no
 * two share a string, and one that agrees with it to its 5000th character; a body of 6000; a text too short to be grouped. Under
 * `closure`, a function whose Map holds a text of 300 KB; under `strong`, an object (in a holder of its own) that a `WeakRef` under
 * `weakly` also points at. Under `fielded`, a Map of three entries, each a run, a value holding views of 20 KB and steps of 2 KB, and a
 * summary.
 */
import v8 from 'node:v8';
import { exactStrings, REGISTRY } from '../../../store-measure/snapshot.ts';

exactStrings();

const text = (head: string, length: number, odd = -1) =>
  [head, ...Array.from({ length: length - head.length }, (_, i) => (i + head.length === odd ? 'Y' : 'x'))].join('');

const kept = new Map<string, string>([['k', text('closure-text-', 300_000)]]);
const holdKept = () => kept.size;
const weakened = () => {
  const held = { brief: text('strong-', 5000) };
  return { strong: { inner: held }, weakly: new WeakRef(held) };
};

const registry = {
  planted: {
    runs: new Map<string, { brief: string }>([
      ['a', { brief: text('brief-', 8192) }],
      ['b', { brief: text('brief-', 8192) }],
      ['c', { brief: text('brief-', 8192) }],
      ['d', { brief: text('brief-', 8192, 5000) }],
    ]),
    bodies: [{ body: text('body-', 6000) }],
    small: { brief: text('small-', 100) },
  },
  fielded: new Map(
    ['a', 'b', 'c'].map((id) => [id, { run: { id }, value: { views: text(`views-${id}-`, 20_000), steps: text(`steps-${id}-`, 2000) }, summary: { id } }]),
  ),
  closure: holdKept,
  ...weakened(),
};
const world = globalThis as Record<string, unknown>;
world[REGISTRY] = registry;
await new Promise((resolve) => setImmediate(resolve));
global.gc?.();
v8.writeHeapSnapshot(process.argv[2]);
