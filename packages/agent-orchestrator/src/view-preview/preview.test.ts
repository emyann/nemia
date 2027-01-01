/**
 * A view previewed before any run (preview.ts), the check of its sample aside (`sample-check.test.ts`): filled as a real try's is,
 * refused by part and place, held to its sizes before anything else is read, and empty of what only a run has.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { ViewPreviewAsked } from 'objects';
import { run } from '../../test/assessed.ts';
import { closeoutIn, gateAsksOf } from '../resource/tries.verb.ts';
import type { Views } from '../summary/reads.verb.ts';
import { parseWorkflow, type StepSpec } from '../workflow.ts';
import { PREVIEW_LEVELS, PREVIEW_SIZES, previewAnswered, previewRead } from './preview.ts';

/** A strict object schema of `properties`. */
const objectOf = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/** The preview of `asked`, its sample taken as its schema's. */
const previewed = (asked: ViewPreviewAsked) => {
  const read = previewRead(asked);
  return 'drawn' in read ? read : previewAnswered(read, []);
};

/** What a preview refuses, each by its part and its place. */
const placesOf = (asked: ViewPreviewAsked) => previewed(asked).refusals.map(({ of, node }) => [of, node]);

/** What a preview refuses, each by its part and its reason. */
const reasonsOf = (asked: ViewPreviewAsked) => previewed(asked).refusals.map(({ of, reason }) => [of, reason]);

const SCHEMA = objectOf({
  found: { type: 'string' },
  rows: { type: 'array', items: objectOf({ step: { type: 'string' }, open: { type: 'integer' } }) },
  none: { type: ['string', 'null'] },
  open: { 'x-shape': 'questions', title: 'To settle' },
  caps: { 'x-shape': 'budgets' },
  cards: { 'x-shape': 'changes' },
  asks: { 'x-shape': 'asks' },
});

const OUTPUT = {
  found: 'Two rules disagree.',
  rows: [{ step: 'review', open: 4 }],
  none: null,
  open: [{ title: 'Which?', body: '', options: [{ label: 'a', meaning: 'b' }], recommended: null, multiple: false }],
  caps: [{ step: 'next', usd: 5, why: 'like runs' }],
  cards: [{ kind: 'Card', action: 'create', name: 'one', resourceVersion: null, body: 'One card', labels: [], files: [] }],
  asks: [
    { kind: 'do', name: 'sign', what: 'Sign it', why: 'It is yours' },
    { kind: 'wait', name: 'hold', on: { kind: 'Run', name: 'r-9' }, why: 'It builds on it' },
  ],
};

/** A view that places some fields, one of them in a group whose title turns out empty, binds another and shows the files. */
const VIEW = {
  root: 'root',
  elements: {
    root: { type: 'Stack', props: {}, children: ['said', 'field:rows', 'lost', 'files'] },
    said: { type: 'Group', props: { title: 'Found' }, children: ['text'] },
    lost: { type: 'Group', props: { title: { $state: '/output/none' } }, children: ['field:open'] },
    text: { type: 'Prose', props: { text: { $state: '/output/found' } }, children: [] },
    files: { type: 'Files', props: { title: 'Files' }, children: [] },
  },
};

describe('a preview is filled as a real closeout and a real gate are', () => {
  const files: Record<string, string> = { 'out.json': JSON.stringify(SCHEMA), 'view.json': JSON.stringify(VIEW) };
  const part = (name: string, lines: string) => parseWorkflow(name, `---\n${lines}\n---\nDo it.\n`, (file) => files[file]);
  const next = { ...part('next', 'kind: step\nplace: git'), after: ['plan'] };
  const cards = { ...part('cards', 'kind: card\nplace: git\nforEach: plan.cards'), after: ['plan'] };

  for (const written of [true, false])
    for (const use of ['closeout', 'gate'] as const)
      test(`for a ${use}, with ${written ? 'a view written' : 'none'}`, () => {
        const key = use === 'gate' ? 'gateView' : 'view';
        const plan: StepSpec = part(
          'plan',
          ['kind: step', 'place: git', 'gate: true', 'output: out.json', ...(written ? [`${key}: view.json`] : [])].join('\n'),
        );
        const steps = [plan, next, cards];
        const record = run({ plan: 't1' });
        const said = { apiVersion: 'nemia/v1', outcome: 'done', summary: 's', artifacts: [], ...OUTPUT };
        const views = new Map([['t1', { state: { attempts: [{ closeout: said }] } }]]) as unknown as Views;
        const closed = { outcome: 'done' as const, summary: 's', artifacts: [], output: OUTPUT };
        const asks = gateAsksOf(
          record,
          plan,
          steps,
          (step) => (step === 'plan' ? closed : undefined),
          () => undefined,
        );
        const served = closeoutIn('/store', record, 'plan', plan, 't1', views, steps, new Map(), asks);
        const { drawn } = previewed({ schema: SCHEMA, use, output: OUTPUT, ...(written ? { view: VIEW } : {}) });
        assert.deepEqual(drawn?.view, served?.[key]);
        assert.equal(drawn?.view.source, written ? 'authored' : 'default');
        assert.deepEqual(drawn?.plain.data.output, served?.output);
        assert.ok(drawn !== undefined && drawn !== null && 'field:open' in drawn.view.elements);
      });
});

describe('what is refused names its part and its place', () => {
  const refused: readonly (readonly [string, ViewPreviewAsked, readonly unknown[]])[] = [
    [
      'a field left out of required',
      { schema: { ...objectOf({ a: objectOf({ b: {} }), c: {} }), required: ['a'] }, use: 'closeout' },
      [['schema', null]],
    ],
    [
      'an object in a field that is not strict',
      { schema: objectOf({ a: { type: 'object', properties: { b: {} } } }), use: 'closeout' },
      [['schema', 'a']],
    ],
    ['a shape there is not', { schema: objectOf({ a: { 'x-shape': 'poll' } }), use: 'closeout' }, [['schema', 'a']]],
    [
      'a prop its part does not take, and a field there is not',
      {
        schema: objectOf({ a: {} }),
        view: {
          root: 'root',
          elements: {
            root: { type: 'Stack', props: {}, children: ['say', 'field:b'] },
            say: { type: 'Prose', props: { text: 'x', size: 2 }, children: [] },
          },
        },
        use: 'gate',
      },
      [
        ['view', 'root'],
        ['view', 'say'],
      ],
    ],
    ['a view with no root', { schema: objectOf({ a: {} }), view: {}, use: 'gate' }, [['view', null]]],
    [
      'an output with a field left out and one not declared',
      { schema: objectOf({ 'a/b': {}, c: {} }), output: { c: 1, d: 2 }, use: 'closeout' },
      [
        ['output', '/a~1b'],
        ['output', '/d'],
      ],
    ],
    [
      'a question that recommends what it does not offer',
      { schema: SCHEMA, output: { ...OUTPUT, open: [{ ...OUTPUT.open[0], recommended: 'z' }] }, use: 'gate' },
      [['output', '/open']],
    ],
    [
      'a budget that is no amount',
      { schema: SCHEMA, output: { ...OUTPUT, caps: [{ ...OUTPUT.caps[0], usd: 0 }] }, use: 'gate' },
      [['output', '/caps']],
    ],
    [
      'one question asked in two fields',
      {
        schema: objectOf({ a: { 'x-shape': 'questions' }, b: { 'x-shape': 'questions' } }),
        output: { a: OUTPUT.open, b: OUTPUT.open },
        use: 'gate',
      },
      [['output', null]],
    ],
  ];
  for (const [what, asked, places] of refused)
    test(what, () => {
      assert.deepEqual(placesOf(asked), places);
      assert.ok(reasonsOf(asked).every(([, reason]) => reason === 'Invalid'));
      assert.equal(previewed(asked).drawn, null);
    });
});

test('a node that names its items by a key its list lacks is told the first keys it has, however many there are', () => {
  const keys = Array.from({ length: 1000 }, (_, i) => `k${i}`);
  const items = objectOf(Object.fromEntries(keys.map((key) => [key, {}])));
  const list = { type: 'Items', props: { items: { $state: '/output/a' }, name: ['x', 'x'], tag: null }, children: [] };
  const view = { root: 'root', elements: { root: { type: 'Stack', props: {}, children: ['list'] }, list } };
  const { refusals } = previewed({ schema: objectOf({ a: { type: 'array', items } }), view, use: 'closeout' });
  assert.deepEqual(
    refusals.map(({ of, node }) => [of, node]),
    [['view', 'list']],
  );
  const said = refusals[0]?.message ?? '';
  assert.ok(said.includes('k0') && !said.includes('k999') && said.length < 1000, said);
});

describe('a part past its size or its nesting is refused before anything else is read', () => {
  const sized = (of: 'schema' | 'view' | 'output', length: number) => {
    const padded = (make: (text: string) => Record<string, unknown>) => make('x'.repeat(length - JSON.stringify(make('')).length));
    const schema = objectOf({ a: { type: 'string' } });
    const view = (title: string) => ({ root: 'r', elements: { r: { type: 'Group', props: { title }, children: [] } } });
    if (of === 'schema')
      return { schema: padded((description) => ({ ...schema, description })), use: 'closeout' } satisfies ViewPreviewAsked;
    if (of === 'view') return { schema, view: padded(view), use: 'closeout' } satisfies ViewPreviewAsked;
    return { schema, output: padded((a) => ({ a })), use: 'closeout' } satisfies ViewPreviewAsked;
  };
  for (const of of ['schema', 'view', 'output'] as const)
    test(`the ${of}, at its limit and one character past it`, () => {
      assert.deepEqual(placesOf(sized(of, PREVIEW_SIZES[of])), []);
      assert.deepEqual(placesOf(sized(of, PREVIEW_SIZES[of] + 1)), [[of, null]]);
      assert.deepEqual(reasonsOf(sized(of, PREVIEW_SIZES[of] + 1)), [[of, 'TooLong']]);
      assert.match(previewed(sized(of, PREVIEW_SIZES[of] + 1)).refusals[0]?.message ?? '', new RegExp(`${PREVIEW_SIZES[of]}.*save`));
    });

  const many = <A>(n: number, of: (i: number) => A) => Array.from({ length: n }, (_, i) => of(i));
  const nested = (n: number, around: (inner: unknown) => unknown) => many(n, () => 0).reduce<unknown>((inner) => around(inner), {});
  const small = objectOf({ a: {} });
  const slow: readonly (readonly [string, ViewPreviewAsked, readonly unknown[]])[] = [
    [
      '117,203 distinct items under uniqueItems',
      { schema: objectOf({ a: { type: 'array', uniqueItems: true } }), output: { a: many(117_203, (i) => i) }, use: 'closeout' },
      [['output', 'TooLong']],
    ],
    [
      '17,260 nodes, each holding the next',
      {
        schema: small,
        view: {
          root: '0',
          elements: Object.fromEntries(many(17_260, (i) => [String(i), { type: 'Stack', props: {}, children: [String(i + 1)] }])),
        },
        use: 'closeout',
      },
      [['view', 'TooLong']],
    ],
    [
      '4,547 nodes of Items, each naming a key that is none of the 13,719 its list declares',
      {
        schema: objectOf({ a: { type: 'array', items: objectOf(Object.fromEntries(many(13_719, (i) => [String(i), {}]))) } }),
        view: {
          root: 'root',
          elements: {
            root: { type: 'Stack', props: {}, children: many(4547, (i) => `i${i}`) },
            ...Object.fromEntries(
              many(4547, (i) => [
                `i${i}`,
                { type: 'Items', props: { items: { $state: '/output/a' }, name: ['lost'], tag: null }, children: [] },
              ]),
            ),
          },
        },
        use: 'closeout',
      },
      [
        ['schema', 'TooLong'],
        ['view', 'TooLong'],
      ],
    ],
    [
      'a union nested 15 deep, two branches each',
      {
        schema: objectOf({ a: JSON.parse(many(15, () => 0).reduce((inner) => `{"anyOf":[${inner},${inner}]}`, '{"type":"string"}')) }),
        use: 'closeout',
      },
      [['schema', 'TooLong']],
    ],
    [
      '29,742 flat fields',
      { schema: objectOf(Object.fromEntries(many(29_742, (i) => [String(i), {}]))), use: 'closeout' },
      [['schema', 'TooLong']],
    ],
    [
      '12,631 nested objects',
      { schema: objectOf({ a: nested(12_631, (inner) => objectOf({ a: inner })) }), use: 'closeout' },
      [['schema', 'TooDeep']],
    ],
  ];
  for (const [what, asked, refused] of slow) test(what, () => assert.deepEqual(reasonsOf(asked), refused));

  const deep = (of: 'schema' | 'view' | 'output', levels: number) => {
    const lists = (held: number) => JSON.parse('['.repeat(held) + ']'.repeat(held)) as unknown;
    if (of === 'schema') return { schema: { ...small, examples: lists(levels - 1) }, use: 'closeout' } satisfies ViewPreviewAsked;
    if (of === 'output') return { schema: small, output: { a: lists(levels - 1) }, use: 'closeout' } satisfies ViewPreviewAsked;
    const text = { type: 'Prose', props: { text: lists(levels - 4) }, children: [] };
    return { schema: small, view: { root: 'r', elements: { r: text } }, use: 'closeout' } satisfies ViewPreviewAsked;
  };
  for (const of of ['schema', 'view', 'output'] as const)
    test(`the ${of}, nested to its limit, a level past it, and deeper than a stack holds: refused by its own name`, () => {
      assert.ok(!reasonsOf(deep(of, PREVIEW_LEVELS)).some(([, reason]) => reason === 'TooDeep'));
      for (const levels of [PREVIEW_LEVELS + 1, 12_000]) assert.deepEqual(reasonsOf(deep(of, levels)), [[of, 'TooDeep']]);
    });
});

test('a check stopped is a refusal of the schema that says by what, and the figure of its time and its memory', () => {
  const read = previewRead({ schema: objectOf({ a: {} }), use: 'closeout' });
  assert.ok(!('drawn' in read));
  const [time, memory, depth] = (['time', 'memory', 'depth'] as const).map((by) => previewAnswered(read, by).refusals);
  assert.deepEqual(
    [time, memory, depth].map((refusals) => refusals?.map(({ reason }) => reason)),
    [['Timeout'], ['OutOfMemory'], ['TooDeep']],
  );
  assert.match(time?.[0]?.message ?? '', /3 seconds.*save/);
  assert.match(memory?.[0]?.message ?? '', /128 MB.*save/);
});

test('with no run, nothing of one is said: no file, nothing spent, no change judged, a wait by its name alone', () => {
  const { drawn } = previewed({ schema: SCHEMA, view: VIEW, output: OUTPUT, use: 'gate' });
  assert.ok(drawn);
  const { data, state } = drawn.plain;
  assert.equal(state, 'open');
  assert.deepEqual([data.files, data.owed], [[], null]);
  assert.deepEqual(data.budgets?.spent.usd, 0);
  assert.deepEqual(
    data.budgets?.steps.map(({ step, usd, spent, measured, workflow }) => [step, usd, spent, measured, workflow]),
    [['next', 5, 0, null, null]],
  );
  assert.deepEqual(
    data.changes?.map(({ node, name, widenedBy, declined, accepted }) => [node, name, widenedBy, declined, accepted]),
    [['', 'one', null, false, false]],
  );
  const [todo, wait] = data.asks;
  assert.deepEqual([todo?.state, todo?.on, todo?.command], ['open', null, null]);
  assert.deepEqual([wait?.on?.name, wait?.on?.title, wait?.on?.status, wait?.on?.step, wait?.on?.costUsd], ['r-9', null, null, null, null]);
  assert.deepEqual(data.titles, { open: 'To settle' });
  assert.deepEqual(Object.keys(data.questions), ['open']);
  assert.ok(!('run' in data) && !('step' in data));
});

test("a closeout's preview is settled, and leaves its budgets and its changes to the fields that list them", () => {
  const { drawn } = previewed({ schema: SCHEMA, output: OUTPUT, use: 'closeout' });
  assert.deepEqual([drawn?.plain.state, drawn?.plain.data.budgets, drawn?.plain.data.changes], ['settled', null, null]);
});
