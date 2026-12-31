/**
 * A step's part (src/lib/stepPart.ts), the one model every size of a step is drawn from: its slots in one order at every size, a
 * slot that does not apply saying none, a step to come showing its declared fields as dashes, Got's lines in the order of their sources,
 * the packet a step hands named alike in its Gave and its taker's Got, and the files its folders hold that its closeout did not name.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { isConditionReason } from 'objects';
import type { StepArtifact } from 'ui/facts/closeoutParts';
import type { RunDetail } from '../src/lib/runView.ts';
import {
  GOT_ORDER,
  PART_SLOTS,
  headOf,
  packetsOfView,
  slotsOf,
  stepFilesOf,
  stepPartOf,
  unnamedOf,
  unnamedSaid,
  anyUnnamed,
  type PartSize,
} from '../src/lib/stepPart.ts';
import { coded, detail, step } from './run.fixture.ts';

type Step = RunDetail['steps'][number];

const NOW = new Date('2026-09-30T05:20:00.000Z');

/** A file a step's folder lists, as the api serves it: its path in that folder, the name it is served by, and its link under `route`. */
const served = (name: string, route: 'files' | 'artifacts' = 'artifacts') => ({
  path: route === 'artifacts' ? `/store/runs/r-1/artifacts/design/${name}` : `/work/r-1/design/${name}`,
  relativePath: name,
  state: 'kept' as const,
  name,
  url: `/api/runs/r-1/steps/design/files/${name}${route === 'files' ? '?from=folder' : ''}`,
  kind: 'text' as const,
  size: 1,
});

/** The closeout of `step()`, with `extra` over it. */
const closeout = (extra: Partial<NonNullable<Step['closeout']>> = {}) =>
  ({
    ...step().closeout!,
    questions: [],
    ...extra,
  }) satisfies NonNullable<Step['closeout']>;

/** design, done: it declares `verdict` (a string) and `pr` (a link), gave both, named one file and left two in its folders. */
const design = () =>
  step({
    name: 'design',
    ...coded('verified ✓'),
    spec: {
      ...step().spec!,
      after: [],
      produces: 'spec',
      fields: [
        { name: 'verdict', shape: null },
        { name: 'pr', shape: 'link' },
      ],
    },
    gate: null,
    denied: null,
    lastLine: null,
    closeout: closeout({
      output: { verdict: 'go', pr: 'https://example.test/pr/1' },
      schema: { verdict: { type: 'string' }, pr: { type: ['string', 'null'] } },
      shapes: { pr: 'link' },
      artifacts: [{ ...served('spec.md'), path: 'spec.md' }],
      values: [],
    }),
    files: [served('spec.md', 'files'), served('notes.txt', 'files')],
    products: { count: 2, size: 2, gone: 0, deeper: false, error: null },
  }) satisfies Step;

/** implement, at work: handed design's output, told by a person, a check and another run, under its agent. */
const implement = () =>
  step({
    name: 'implement',
    ...coded('working'),
    spec: { ...step().spec!, after: ['design'], consumes: ['spec'], agent: 'implementer' },
    gate: null,
    denied: null,
    closeout: null,
    unreadable: null,
    files: [],
    layers: {
      agent: 'You are the implementer.',
      instructions: null,
      custom: null,
      factory: null,
      agentSkills: ['look'],
      policy: 'dontAsk',
      addedSkills: [],
      fence: [],
      task: null,
      via: 'brief',
    },
    taskParts: [
      { kind: 'text', text: 'The run says build.', source: 'run' },
      { kind: 'from', run: 'r-0', asked: 'what landed', body: 'It landed.', how: 'read' },
      { kind: 'text', text: 'The check refused.', source: 'check', step: 'implement' },
      { kind: 'text', text: 'Design gave this.', source: 'step', step: 'design' },
      { kind: 'text', text: 'Make it so.', source: 'person' },
    ],
  }) satisfies Step;

/** review, to come: it declares `findings`, a list of objects, and has run no try. */
const review = () =>
  step({
    name: 'review',
    ...coded('waiting'),
    spec: {
      ...step().spec!,
      after: ['implement'],
      fields: [
        { name: 'findings', shape: null },
        { name: 'sha', shape: 'commit' },
      ],
    },
    gate: null,
    denied: null,
    needs: null,
    closeout: null,
    unreadable: null,
    files: [],
    tries: [],
    shown: null,
    check: null,
    timeline: [],
    layers: null,
    taskParts: null,
  }) satisfies Step;

const run = () =>
  detail({
    holding: null,
    waiting: null,
    graph: {
      roots: ['design'],
      edges: [
        { from: 'design', to: 'implement', kind: 'after' },
        { from: 'implement', to: 'review', kind: 'after' },
      ],
      nodes: [
        { name: 'design', kind: 'step' },
        { name: 'implement', kind: 'step' },
        { name: 'review', kind: 'step' },
      ],
    },
    steps: [design(), implement(), review()],
  }) satisfies RunDetail;

test('the slots come out in one order at every size, a smaller size leaving some out', () => {
  const part = stepPartOf(run(), 'implement', NOW);
  const sizes: PartSize[] = ['S', 'M'];
  for (const size of sizes) {
    const slots = slotsOf(part, size).map((s) => s.slot);
    assert.deepEqual(
      slots,
      PART_SLOTS.filter((slot) => slots.includes(slot)),
      `${size} keeps the order`,
    );
    assert.equal(slots[0], 'head', `${size} starts at the head`);
  }
  assert.deepEqual(
    slotsOf(part, 'M').map((s) => s.slot),
    [...PART_SLOTS],
  );
});

test('what the try shown was offered is a record, once its fixes can no longer be pressed', () => {
  const offered = (pressable: boolean) => {
    const own = implement();
    const blocker = { reason: 'CheckFailed' as const, message: 'No label matches.', remedies: [], pressable };
    const [shown] = step().tries;
    const check = { ...conditionOf('turn', null), blocker };
    const ci = { ...conditionOf('ci', null), blocker: { ...blocker, message: 'CI is red.' } };
    return stepPartOf(
      detail({ steps: [{ ...own, tries: [{ ...shown, try: 1, check, checks: [check, ci] }], shown: 1 }] }),
      'implement',
      NOW,
    );
  };
  const { offered: left } = offered(false);
  assert.deepEqual(
    left === 'none' ? [] : left.map((one) => one.message),
    ['No label matches.', 'CI is red.'],
    'each check that stopped it',
  );
  assert.equal(offered(true).offered, 'none');
});

test('a slot that does not apply says none, the head never', () => {
  const part = stepPartOf(run(), 'review', NOW);
  assert.equal(part.asks, 'none');
  assert.equal(part.approved, 'none');
  assert.equal(part.got, 'none');
  assert.equal(part.said, 'none');
  assert.equal(part.head.time === 'none', false);
  assert.equal(part.head.step, 'review');
  const gone = stepPartOf(run(), 'nowhere', NOW);
  assert.deepEqual([gone.asks, gone.got, gone.said, gone.gave, gone.detail], ['none', 'none', 'none', 'none', 'none']);
});

test('a step to come shows its declared fields, in order, as dashes drawn by their widgets', () => {
  const gave = stepPartOf(run(), 'review', NOW).gave;
  assert.notEqual(gave, 'none');
  if (gave === 'none') return;
  assert.deepEqual(
    gave.fields.map((f) => [f.name, f.widget, f.given]),
    [
      ['findings', 'json', false],
      ['sha', 'commit', false],
    ],
  );
});

test("Got orders its lines you, steps, checks, other runs, the run, its agent, whatever the task's order", () => {
  const got = stepPartOf(run(), 'implement', NOW).got;
  assert.notEqual(got, 'none');
  if (got === 'none') return;
  assert.deepEqual(
    got.map((line) => line.from),
    ['you', 'step', 'check', 'other-run', 'run', 'agent'],
  );
  assert.deepEqual(
    got.map((line) => GOT_ORDER.indexOf(line.from)),
    [0, 1, 2, 3, 4, 5],
  );
  const handed = got.find((line) => line.from === 'step');
  assert.equal(handed?.from === 'step' && handed.packet?.label, 'design');
  const agent = got.find((line) => line.from === 'agent');
  assert.deepEqual(agent?.from === 'agent' && [agent.agent, agent.skills], ['implementer', ['look']]);
});

test("a step's Gave and its taker's Got name the packet alike; Gave holds its fields by widget, its files and its unnamed count", () => {
  const gave = stepPartOf(run(), 'design', NOW).gave;
  assert.notEqual(gave, 'none');
  if (gave === 'none') return;
  assert.equal(gave.thing, 'spec');
  assert.deepEqual(gave.consumers, ['implement'], "the run's steps that consume the thing, in the run's order");
  assert.deepEqual(
    gave.fields.map((f) => [f.name, f.widget, f.value]),
    [
      ['verdict', 'prose', 'go'],
      ['pr', 'link', 'https://example.test/pr/1'],
    ],
  );
  assert.deepEqual(
    gave.files.map((f) => f.relativePath),
    ['spec.md'],
  );
  assert.equal(gave.unnamed.count, 2, 'notes.txt of its own folder, and one more in its files folder than the closeout named');
  assert.deepEqual(
    packetsOfView(run()),
    [{ from: 'design', to: 'implement', label: 'design', fields: 2, files: 1 }],
    "the graph's packet counts what the giver's shown try gave",
  );
});

test('a field whose questions the asks slot draws is still one of what the step gave', () => {
  const asking = step({
    name: 'design',
    ...coded('awaiting approval'),
    gate: { awaiting: true, approval: null },
    spec: { ...design().spec!, fields: [{ name: 'open', shape: 'questions' }] },
    closeout: closeout({
      output: { open: [] },
      schema: { open: { type: 'array' } },
      shapes: { open: 'questions' },
      questions: [{ field: 'open', questions: [] }],
    }),
  });
  const part = stepPartOf(detail({ holding: null, waitingOnYou: ['design'], steps: [asking] }), 'design', NOW);
  assert.notEqual(part.asks, 'none');
  assert.deepEqual(part.gave !== 'none' && part.gave.fields.map((f) => f.name), ['open']);
});

test('the asks slot holds what a waiting step asks of a person, and what any step waits for', () => {
  const gated = step({ ...coded('awaiting approval'), gate: { awaiting: true, approval: null }, needs: 'Approve the plan.' });
  const part = stepPartOf(detail({ holding: null, steps: [gated] }), 'implement', NOW);
  assert.notEqual(part.asks, 'none');
  if (part.asks === 'none') return;
  assert.equal(part.asks.gate?.awaiting, true);
  assert.equal(part.asks.needs, 'Approve the plan.');
  const waits = step({ ...coded('waiting'), waitingFor: { words: 'a slot', advice: 'wait' }, gate: null });
  const waiting = stepPartOf(detail({ holding: null, steps: [waits] }), 'implement', NOW).asks;
  assert.equal(waiting !== 'none' && waiting.waitingFor?.words, 'a slot');
});

test('a step the run waits on a person for asks, though none of the five says what: its part offers the answer (a check refused, a loop out of rounds)', () => {
  const refused = step({ ...coded('failed ✗ check (exit 1)'), gate: null });
  const waited = stepPartOf(detail({ holding: null, waitingOnYou: ['implement'], steps: [refused] }), 'implement', NOW).asks;
  assert.notEqual(waited, 'none');
  const out = step({ ...coded('rounds exhausted'), gate: null });
  assert.notEqual(stepPartOf(detail({ holding: null, waitingOnYou: [], steps: [out] }), 'implement', NOW).asks, 'none');
});

test('the detail is of the try shown, and the head offers every try with it', () => {
  const part = stepPartOf(run(), 'implement', NOW);
  assert.deepEqual(part.head.tries, [1, 2]);
  assert.equal(part.head.shown, 2);
  assert.equal(part.detail !== 'none' && part.detail.debug.try, 2);
});

test("a file the closeout named is what the api says of it, else its own folder's copy matched by its path from the step's folder", () => {
  const named = design();
  const by = (artifacts: StepArtifact[]) => {
    const files = stepFilesOf({ ...named, closeout: { ...named.closeout!, artifacts } });
    return { named: files.named.map((f) => ('url' in f ? f.url : null)), unnamed: files.unnamed.map((f) => f.relativePath) };
  };
  assert.deepEqual(by(named.closeout!.artifacts as StepArtifact[]), {
    named: ['/api/runs/r-1/steps/design/files/spec.md'],
    unnamed: ['notes.txt'],
  });
  assert.deepEqual(by([{ path: '/elsewhere/notes.txt', relativePath: 'notes.txt' }]), {
    named: ['/api/runs/r-1/steps/design/files/notes.txt?from=folder'],
    unnamed: ['spec.md'],
  });
  assert.deepEqual(by([{ path: '/store/runs/r-1/work/notes.txt' }]), { named: [null], unnamed: ['spec.md', 'notes.txt'] });
});

test('what a step left unnamed is counted off its totals, less each file named that is in its files folder, there or gone', () => {
  const products = { count: 3, size: 1, gone: 1, deeper: false, error: null };
  const lost = { path: 'run.log', relativePath: 'run.log', state: 'lost', name: 'run.log', kind: 'text', size: 9 } as const;
  const left = (over: Partial<NonNullable<Step['products']>>, artifacts: StepArtifact[]) =>
    unnamedOf({ ...design(), files: [], products: { ...products, ...over }, closeout: closeout({ artifacts }) });
  assert.equal(
    left({ count: 1 }, [{ path: 'draft.md', relativePath: 'draft.md' }]).count,
    0,
    'a file named from the workspace that never arrived is counted by its folder, and is named',
  );
  assert.equal(
    left({ count: 1 }, [{ path: '/work/make/draft.md', relativePath: 'draft.md' }]).count,
    1,
    "one named in a folder step's own folder is not of its files folder",
  );
  assert.equal(left({}, [served('spec.md'), lost]).count, 1);
  assert.equal(
    left({}, [served('spec.md'), served('spec.md'), { path: '/tmp/x' }]).count,
    2,
    'one named twice is one, one outside is none',
  );
  assert.equal(left({ count: 0 }, [lost]).count, 0, 'never fewer than none');
  assert.ok(unnamedSaid(left({ deeper: true }, [lost])).startsWith('2+ '));
  assert.deepEqual(
    [{ count: 0 }, { count: 0, deeper: true }, { count: 0, error: 'EACCES' }].map((over) => anyUnnamed(left(over, []))),
    [false, true, true],
  );
});

test('a file named twice keeps its first entry, which carries the pair the api laid on it', () => {
  const named = design();
  const shot = {
    path: 'shot.png',
    relativePath: 'shot.png',
    state: 'kept' as const,
    name: 'shot.png',
    url: '/api/shot.png',
    kind: 'image' as const,
    size: 9,
  };
  const before = { path: 'was.png', from: 'closeout' as const, url: '/api/was.png' };
  const artifacts = [{ ...shot, says: 'The page at rest.', before }, shot];
  assert.deepEqual(stepFilesOf({ ...named, closeout: { ...named.closeout!, artifacts } }).named, [artifacts[0]]);
});

test("a named file served by its folder's listing keeps what its step said of it", () => {
  const named = design();
  const artifacts = [{ path: '/work/notes.txt', relativePath: 'notes.txt', says: 'The page at rest.', before: { path: 'was.png' } }];
  const [file] = stepFilesOf({ ...named, closeout: { ...named.closeout!, artifacts } }).named;
  assert.ok(file && 'url' in file, 'served by the listing');
  assert.deepEqual([file.says, file.before], ['The page at rest.', { path: 'was.png' }]);
});

/** A condition check of a wait node as the api serves it, with what its writer said. */
const conditionOf = (
  name: string,
  written: { status: 'True' | 'False' | 'Unknown'; reason: string | null; message: string | null } | null,
) => {
  const { reason } = written ?? { reason: null };
  if (reason !== null && !isConditionReason(reason)) throw new Error('the fixture names a code objects refuses');
  return {
    name,
    command: `condition: ${name}`,
    started: null,
    ended: null,
    taskId: null,
    verdict: null,
    unblock: null,
    oomKilled: null,
    refused: null,
    condition: {
      name,
      try: 1,
      status: written?.status ?? null,
      message: written?.message ?? null,
      writtenAt: null,
      lastTransitionTime: null,
      reason,
      subject: null,
      link: null,
      unblock: null,
    },
  };
};

test("a wait node hands each condition's served reason and message to its head, and none where the writer gave none", () => {
  const checks = [conditionOf('turn', { status: 'Unknown', reason: 'Queued', message: 'position 3 of 5' }), conditionOf('ci', null)];
  const wait = step({
    name: 'land',
    spec: {
      after: ['design'],
      loop: null,
      rounds: null,
      harness: null,
      model: null,
      effort: null,
      context: null,
      place: null,
      resume: null,
      fence: null,
      sandbox: null,
      tools: null,
      deadlineSeconds: null,
      waitsFor: ['turn', 'ci'],
    },
    checks,
    check: checks[0] ?? null,
  });
  const { waits } = stepPartOf(detail({ holding: null, steps: [wait] }), 'land', NOW).head;
  assert.ok(waits !== 'none');
  assert.deepEqual(
    waits.map(({ line }) => [line.name, line.tag, line.message]),
    [
      ['turn', 'Queued', 'position 3 of 5'],
      ['ci', 'Pending', null],
    ],
  );
});

test('a step with a session gives its head the one condition its checks wait on now, and none while it works or a command of them runs', () => {
  const checks = [
    conditionOf('pushed', { status: 'True', reason: null, message: null }),
    conditionOf('tests', { status: 'Unknown', reason: 'Running', message: 'the tests run' }),
  ];
  const headOn = (word: 'checking' | 'checking, on a condition' | 'running (working)') =>
    stepPartOf(detail({ holding: null, steps: [step({ ...coded(word), checks, check: checks[1] })] }), step().name, NOW).head;
  const head = headOn('checking, on a condition');
  const { waits } = head;
  assert.ok(waits !== 'none');
  assert.deepEqual(
    waits.map(({ line }) => line.name),
    ['tests'],
  );
  assert.equal(head.tag.word, 'waits on tests');
  assert.deepEqual([head.tag.color, head.hue], ['neutral', 'none'], 'nothing of it is at work');
  assert.ok(head.time !== 'none');
  assert.deepEqual([head.time.label, head.time.ink], ['Waiting', 'muted']);
  assert.equal(headOn('running (working)').waits, 'none');
  const running = headOn('checking');
  assert.deepEqual([running.waits, running.tag.color], ['none', 'alive']);
});

test('the head of a card node says what it did to its cards, before the run is read and after', () => {
  const shelve = step({
    name: 'shelve',
    phase: 'succeeded',
    reason: 'Sent',
    on: null,
    via: null,
    sent: { cards: [], at: NOW.toISOString() },
  });
  const run = detail({ holding: null, steps: [shelve] });
  assert.equal(headOf({ run, step: 'shelve', now: NOW }).tag.word, 'no card');
  assert.equal(headOf({ run, step: 'shelve', detail: run, now: NOW }).tag.word, 'no card');
});

test('a step the run says alone is drawn from its current try: its place words need no tries read, and a packet from a giver not read carries no counts', () => {
  const second = step({ ...coded('verified ✓'), tries: [], read: false, current: { ...step().current!, try: 2, round: 1 } });
  const looping = step({
    name: 'review',
    ...coded('running (working)'),
    tries: [],
    read: false,
    spec: { ...step().spec!, loop: 'implement', rounds: 3 },
    current: { ...step().current!, try: 1, round: 1 },
  });
  const view = detail({ holding: null, steps: [second, looping] });
  assert.equal(headOf({ run: view, step: 'implement', detail: view, now: NOW }).round, 'try 2 · round 1 of 3'.replace('try 2', '2 tries'));
  assert.equal(headOf({ run: view, step: 'review', detail: view, now: NOW }).round, 'try 1 · round 1 of 3');
  const giver = step({ name: 'design', read: false, spec: { ...step().spec!, produces: 'plan' } });
  const taker = step({ name: 'build', spec: { ...step().spec!, consumes: ['plan'] } });
  assert.deepEqual(
    packetsOfView(detail({ steps: [giver, taker] })),
    [{ from: 'design', to: 'build', label: 'design', fields: null, files: null }],
    'a giver not read says its label alone',
  );
});

test('a step whose next try waits for its install is at rest, says why, and dates its wait by the ask alone', () => {
  const memory = { for: 'memory', needBytes: 2.5 * 2 ** 30, roomBytes: 2 ** 29, keptBytes: null } as const;
  const failed = { ...coded('verified ✓'), phase: 'failed', reason: 'CheckFailed' } as const;
  const headWith = (extra: Partial<Step>) =>
    stepPartOf(
      detail({ holding: null, steps: [step({ ...failed, queuedFor: { task: 'install', wait: memory }, ...extra })] }),
      step().name,
      NOW,
    ).head;
  const own = headWith({});
  assert.deepEqual([own.state, own.kind, own.hue, own.tag.color], ['queued', 'done', 'none', 'neutral']);
  assert.ok(own.note !== 'none' && own.note !== null && own.time !== 'none');
  for (const fact of ['install', 'memory', '2.5Gi']) assert.ok(own.note.text.includes(fact), fact);
  assert.deepEqual([own.time.label, own.time.value], ['Queued', '—'], 'never since its last try ended');
  const asked = headWith({ pendingAsk: { act: 'retry', at: '2026-09-30T05:10:00.000Z' } });
  assert.ok(asked.time !== 'none');
  assert.deepEqual([asked.state, asked.time.label, asked.time.value], ['queued', 'Queued', '10m']);
});
