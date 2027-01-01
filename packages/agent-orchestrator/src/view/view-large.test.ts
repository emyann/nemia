/**
 * A view too large for any real one, judged as the loader judges one read from disk (`viewFaults`): the work is in proportion to the view
 * and its schema, and what is refused is short however much is wrong. The work is counted, never timed: each list, object or name the view
 * or the schema holds counts the reads made of it, and the reading stops, failing the test, once they pass what one pass can take.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { WorkflowError, type StepOutput } from '../step/step.ts';
import { viewRefusals } from './refusals.ts';
import { FAULTS_MOST, viewChecked, viewFaults } from './view.ts';

/** The most characters one fault is said in, as the doc of `FAULTS_MOST` promises. */
const FAULT_MOST = 1200;

const many = <A>(n: number, of: (i: number) => A) => Array.from({ length: n }, (_, i) => of(i));

/** A count of reads that fails at the first past `most`. */
const counter = (most: number) => {
  let reads = 0;
  return {
    read: () => {
      reads += 1;
      if (reads > most) assert.fail(`more than ${most} reads`);
    },
    reads: () => reads,
  };
};
type Counter = ReturnType<typeof counter>;

/** `list`, each read of an item of it counted. */
const countedList = (list: string[], { read }: Counter) =>
  new Proxy(list, {
    get: (held, key, receiver) => {
      if (typeof key === 'string' && /^\d/.test(key)) read();
      return Reflect.get(held, key, receiver) as unknown;
    },
  });

/** `held`, each read of a key of it counted. */
const countedKeys = (held: Record<string, unknown>, { read }: Counter) =>
  new Proxy(held, {
    getOwnPropertyDescriptor: (one, key) => {
      read();
      return Reflect.getOwnPropertyDescriptor(one, key);
    },
  });

/** `rest` with a `name` or a `key`, each read of it counted. */
const countedName = <K extends 'name' | 'key', R extends object>(key: K, name: string, rest: R, { read }: Counter) =>
  Object.defineProperty({ ...rest }, key, {
    enumerable: true,
    get: () => {
      read();
      return name;
    },
  }) as R & Record<K, string>;

const outputOf = (properties: Record<string, unknown>) =>
  ({
    file: 'x.schema.json',
    schema: {
      type: 'object',
      properties: properties as StepOutput['schema']['properties'],
      required: Object.keys(properties),
      additionalProperties: false,
    },
  }) satisfies StepOutput;

const faultsOf = (elements: Record<string, unknown>, properties: Record<string, unknown> = {}, root = 'root') =>
  viewFaults({ root, elements }, outputOf(properties), 'closeout', 'step');

const stack = (children: string[]) => ({ type: 'Stack', props: {}, children });

describe('the work is in proportion to the view', () => {
  test('17,260 nodes, each holding the next: each child is read a few times', () => {
    const count = counter(10 * 17_260);
    const chain = many(17_260, (i) => [`n${i}`, stack(countedList(i === 17_259 ? [] : [`n${i + 1}`], count))] as const);
    assert.deepEqual(faultsOf(Object.fromEntries(chain), {}, 'n0'), []);
    assert.ok(count.reads() >= 17_259, 'the reads are counted');
  });

  test('14,975 nodes under one: each name is compared a few times', () => {
    const count = counter(10 * 14_976);
    const node = (key: string, type: string, children: string[]) =>
      countedName('key', key, { type, children, acts: false, bound: [], listed: [] }, count);
    const under = many(14_975, (i) => node(`n${i}`, 'Stack', []));
    const root = node(
      'root',
      'Stack',
      many(14_975, (i) => `n${i}`),
    );
    assert.deepEqual(viewRefusals({ use: 'closeout', root: 'root', nodes: [root, ...under] }, [], 'step'), []);
    assert.ok(count.reads() >= 14_975, 'the reads are counted');
  });

  test('10,000 fields placed by name, each bound too: each name is compared a few times', () => {
    const count = counter(10 * 10_000);
    const fields = many(10_000, (i) => countedName('name', `f${i}`, { list: true, answered: false }, count));
    const children = many(10_000, (i) => `field:f${i}`);
    const bound = many(10_000, (i) => ({ path: `/output/f${i}`, field: `f${i}` }));
    const root = { key: 'root', type: 'Stack', children, acts: false, bound, listed: [] };
    assert.deepEqual(viewRefusals({ use: 'closeout', root: 'root', nodes: [root] }, fields, 'step'), []);
    assert.ok(count.reads() >= 10_000, 'the reads are counted');
  });

  test('4,547 nodes of Items over a list that declares 13,719 keys: the keys are read once, and few are written', () => {
    const count = counter(3 * 13_719);
    const keys = countedKeys(Object.fromEntries(many(13_719, (i) => [`k${i}`, {}])), count);
    const items = { items: { $state: '/output/a' }, name: ['lost'], tag: null };
    const elements = {
      root: stack(many(4547, (i) => `i${i}`)),
      ...Object.fromEntries(many(4547, (i) => [`i${i}`, { type: 'Items', props: items, children: [] }])),
    };
    const faults = faultsOf(elements, { a: { type: 'array', items: { type: 'object', properties: keys } } });
    assert.ok(count.reads() >= 13_719, 'the reads are counted');
    assert.equal(faults[0]?.node, 'i0');
    assert.match(faults[0]?.message ?? '', /`k0`.* 13714 more/);
  });
});

describe('what is refused is short, and says how much more there is', () => {
  const LONG = 'k'.repeat(100_000);
  const lost = (n: number) => many(n, (i) => `${i}${'x'.repeat(200)}`);
  const props = Object.fromEntries(lost(10_000).map((name) => [name, 1]));
  const ROWS: Record<string, { element: Record<string, unknown>; more?: number }> = {
    'children it has not': { element: stack(lost(10_000)), more: 9995 },
    'props its part does not take': { element: { type: 'Stack', props, children: [] }, more: 9995 },
    'keys no node has': { element: { ...stack([]), ...props }, more: 9995 },
    'paths under no field': {
      element: {
        type: 'Stack',
        props: Object.fromEntries(lost(10_000).map((name) => [name, { $state: `/output/${name}` }])),
        children: [],
      },
      more: 9995,
    },
    'keys its items have not': {
      element: { type: 'Items', props: { items: { $state: '/output/a' }, name: lost(10_000), tag: null }, children: [] },
      more: 9995,
    },
    'a part as long': { element: { type: LONG, props: {}, children: [] } },
    'an expression under a long name': { element: { type: 'Prose', props: { text: { $cond: 1 } }, children: [] } },
  };
  const a = { type: 'array', items: { type: 'object', properties: Object.fromEntries(lost(50).map((name) => [`d${name}`, {}])) } };
  for (const [row, { element, more }] of Object.entries(ROWS))
    test(`a node keyed by 100,000 characters, with ${row}`, () => {
      const faults = faultsOf({ root: stack([LONG]), [LONG]: element }, { a });
      assert.equal(faults[0]?.node, LONG, 'the node is named whole');
      for (const { message } of faults) assert.ok(message.length <= FAULT_MOST, `${message.length}`);
      if (more !== undefined) assert.ok(faults.some(({ message }) => message.includes(`${more} more`)));
    });

  test('a fault in every one of 5,000 nodes: the first are said and the rest counted, also once thrown for a view read from disk', () => {
    const elements = Object.fromEntries(many(5000, (i) => [`${i}-${LONG.slice(0, 100)}`, { type: 'Chart', props: {}, children: lost(6) }]));
    const spec = { root: 'root', elements: { root: stack([]), ...elements } };
    const faults = viewFaults(spec, outputOf({}), 'closeout', 'step');
    assert.equal(faults.length, FAULTS_MOST + 1);
    assert.equal(faults.at(-1)?.node, null);
    assert.match(faults.at(-1)?.message ?? '', new RegExp(`${3 * 5000 - FAULTS_MOST} more`));
    const most = (FAULTS_MOST + 1) * (FAULT_MOST + 100);
    assert.throws(
      () => viewChecked('a', { file: 'x.json', spec }, outputOf({}), 'closeout', 'step'),
      (err) => err instanceof WorkflowError && err.message.length <= most && JSON.stringify(err.details).length <= 2 * most,
    );
  });
});
