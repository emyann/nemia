/**
 * The factory controller's pass over a memory of template readings (`TemplateReadings`): a pass that finds no file changed makes no
 * reading, and a file of the template or of an add-on changed is seen by the next, as it was with no memory. On a scratch builtin folder
 * (`test/starting.ts`): `mill` and two add-ons, `proof` and `polish`, which insert a step each.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { beforeEach, describe, test } from 'vitest';
import { millBuiltins, respecified } from '../../../test/starting.ts';
import { templated, withBuiltins } from '../../../test/templated.ts';
import { createFactoryAt, readFactoryAt, readStatus } from '../../../testing.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { TemplateReadings, templateReadingsMemo, type TemplateReadingsMemo } from '../../template/readings.verb.ts';
import { Invalid } from '../../refusal/refusal.ts';
import { START_CALL } from '../../fixes/index.ts';
import { addOnsWanted } from './add-ons.verb.ts';
import { appliedDir, treeDir, treeWiringOf } from './applied.store.ts';
import { BUILTIN_STEPS } from '../../folder/folder.store.ts';
import { lintedTemplate } from '../../template/template.verb.ts';
import { FactoryDoor, factoryOrNone } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { mergeBreaks, reconcileOnce } from './applied.verb.ts';
import { renderedAt } from './rendered.verb.ts';
import type { TemplateAt } from '../factory.ts';

const ADD_ONS = ['proof', 'polish'];

let root: string;
let builtins: string;
let memo: TemplateReadingsMemo;

/** `text` of the file `at` of the builtin folder, changed by `change`. */
const changed = (at: string, change: (text: string) => string) => {
  const file = path.join(builtins, at);
  fs.writeFileSync(file, change(fs.readFileSync(file, 'utf8')));
};

/** `program` run at this test's store, builtin folder and memory. */
const run = <A>(program: Effect.Effect<A, unknown, StoreRoot>) =>
  Effect.runPromise(
    withBuiltins(program, builtins).pipe(Effect.provideService(StoreRoot, root), Effect.provideService(TemplateReadings, memo)),
  );

/** A factory `name` filed on `mill` with both add-ons as they are now, holding `proofCommand`. */
async function filed(name: string, proofCommand: string) {
  const asked = { factory: name, attach: ADD_ONS, detach: [], renames: [], verb: 'test', notDone: 'Nothing was filed.', call: START_CALL };
  const addOns = await run(addOnsWanted([], asked));
  const version = /version: (\S+)/.exec(fs.readFileSync(path.join(builtins, 'mill', 'nemia.yaml'), 'utf8'))?.[1] ?? '';
  createFactoryAt(root, {
    name,
    volumes: [{ path: scratch('wf-rendered-volume-'), readOnly: false }],
    workflows: [],
    hires: {},
    schedules: {},
    settings: { proofCommand },
    template: { source: 'mill', version, addOns },
    tree: treeDir(root, name),
  });
}

/** The `Applied` condition the controller wrote of the factory `name`. */
const applied = (name: string) => readStatus(root, name)?.conditions.find((one) => one.type === 'Applied');

beforeEach(() => {
  root = scratch('wf-rendered-');
  memo = templateReadingsMemo();
  builtins = millBuiltins((dir, from) => templated(root).exportTemplate({ dir, from }));
  const polish = path.join(builtins, 'add-ons', 'polish');
  fs.cpSync(path.join(builtins, 'add-ons', 'rival'), polish, { recursive: true });
  fs.renameSync(path.join(polish, 'steps/proof.md'), path.join(polish, 'steps/polish.md'));
  fs.renameSync(path.join(polish, 'agents/rival-agent'), path.join(polish, 'agents/polish-agent'));
  const renamed = (text: string) =>
    text.replaceAll('proofCommand', 'polishCommand').replaceAll('proof', 'polish').replaceAll('rival', 'polish');
  changed('add-ons/polish/nemia.yaml', renamed);
  changed('add-ons/polish/agents/polish-agent/agent.yaml', renamed);
  changed('add-ons/proof/agents/proof-agent/instructions.md', () => 'You proof with ${{ settings.proofCommand }}.\n');
});

describe('what a program listens to is held to the whole the factory is made of', () => {
  const listening = (entry: string, heard = '') => {
    const file = path.join(builtins, 'mill/programs/keeper/program.yaml');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      `apiVersion: nemia.dev/v1alpha1\nkind: Program\nmetadata:\n  name: keeper\nspec:\n  run: node keeper.ts\n  listens:\n    - ${entry}\n`,
    );
    respecified(path.join(builtins, 'mill'), (spec) => {
      spec.settings = { ...spec.settings, heard: { type: 'string', description: 'What it hears.', default: heard } };
    });
  };
  const made = (...sets: string[]) => run(renderedAt({ source: 'mill' }, { sets, offered: {} }));
  const listensIn = (read: Awaited<ReturnType<typeof made>>) => {
    assert.ok('entries' in read, 'problems' in read ? read.problems.join('\n') : '');
    const wiring = treeWiringOf(read.entries);
    assert.ok('wiring' in wiring);
    return wiring.wiring.programs?.keeper;
  };
  const refusedNaming = async (word: string) => {
    const read = await made();
    assert.ok('problems' in read);
    assert.equal(read.problems.length, 1, read.problems.join('\n'));
    assert.ok(read.problems[0]?.includes(word), read.problems[0]);
    await assert.rejects(run(lintedTemplate(path.join(builtins, 'mill'), undefined)), Invalid);
  };

  test('its own workflows and steps, and the builtin ones, are heard, and it writes nothing', async () => {
    listening('{ event: StepSignedOff, workflow: dev, step: review, labels: { team: web } }');
    await run(lintedTemplate(path.join(builtins, 'mill'), undefined));
    assert.deepEqual(listensIn(await made()), {
      run: 'node keeper.ts',
      writes: [],
      listens: [{ event: 'StepSignedOff', workflow: 'dev', step: 'review', labels: { team: 'web' } }],
    });
    const [builtin] = BUILTIN_STEPS;
    listening(`{ event: StepStarted, workflow: ${builtin?.workflow}, step: ${builtin?.name} }`);
    assert.equal(listensIn(await made())?.listens?.length, 1);
  });

  test('REFUSED at the make and at the lint: a workflow, or a step, the factory does not have', async () => {
    listening('{ event: RunFailed, workflow: nowhere }');
    await refusedNaming('nowhere');
    listening('{ event: StepStarted, workflow: triage, step: review }');
    await refusedNaming('triage');
  });

  test('a setting gives the event, refused once rendered where it is none; a narrowing it renders blank is left out', async () => {
    listening("{ event: '${{ settings.heard }}' }", 'RunDone');
    await refusedNaming('RunDone');
    assert.deepEqual(listensIn(await made('heard=RunFailed'))?.listens, [{ event: 'RunFailed' }]);
    listening("{ event: RunFailed, workflow: '${{ settings.heard }}', labels: { team: '${{ settings.heard }}' } }");
    assert.deepEqual(listensIn(await made())?.listens, [{ event: 'RunFailed' }]);
  });

  test('an upgrade is refused what its merge would leave a program listening to, and not what it already did', async () => {
    listening('{ event: RunFailed, workflow: dev }');
    const now = await made();
    assert.ok('entries' in now);
    const detached = now.entries.map((entry) =>
      entry.path === 'factory.json' ? { ...entry, bytes: Buffer.from(entry.bytes.toString('utf8').replace('"dev",', '')) } : entry,
    );
    const moved = detached.map((entry) => {
      if (entry.path !== 'factory.json') return entry;
      const wiring = JSON.parse(entry.bytes.toString('utf8')) as { programs: { keeper: { listens: unknown[] } } };
      wiring.programs.keeper.listens.unshift({ event: 'RunStarted' });
      return { ...entry, bytes: Buffer.from(JSON.stringify(wiring)) };
    });
    assert.equal(mergeBreaks('press', detached, now.entries, now).length, 1);
    assert.deepEqual(mergeBreaks('press', moved, detached, now), [], 'an entry that moved is no new break');
  });
});

describe('a render is kept by each part it is made from', () => {
  const extra = { extra: { type: 'string', description: 'One more.', default: 'none' } } as const;
  const asked = { sets: [], held: { proofCommand: 'make a' }, offered: {} };
  const others: Record<string, readonly [Partial<TemplateAt>, Partial<Parameters<typeof renderedAt>[1]>]> = {
    'a setting given': [{}, { sets: ['proofCommand=make b'] }],
    'a setting held': [{}, { held: { proofCommand: 'make c' } }],
    'no settings held, where some were': [{}, { held: undefined }],
    'a setting offered beside the template': [{}, { offered: extra }],
    'a suggested start accepted': [{ accepts: ['dev'] }, {}],
    'an add-on fewer': [{}, { addOns: [] }],
  };
  for (const [what, [template, other]] of Object.entries(others))
    test(`${what} is another render, the one made with no memory`, async () => {
      await filed('press', 'make proof');
      const addOns = readFactoryAt(root, 'press')?.template?.addOns;
      const at = { source: 'mill' };
      await run(renderedAt(at, { ...asked, addOns }));
      const read = await run(renderedAt({ ...at, ...template }, { ...asked, addOns, ...other }));
      assert.equal(memo.made.rendered, 2);
      const unkept = Effect.provideService(renderedAt({ ...at, ...template }, { ...asked, addOns, ...other }), TemplateReadings, undefined);
      assert.deepEqual(read, await run(unkept));
    });

  test('the same template named by its folder is another render: the lock file says where it is from', async () => {
    await filed('press', 'make proof');
    const addOns = readFactoryAt(root, 'press')?.template?.addOns;
    await run(renderedAt({ source: 'mill' }, { ...asked, addOns }));
    await run(renderedAt({ source: path.join(builtins, 'mill') }, { ...asked, addOns }));
    assert.deepEqual([memo.made.assembled, memo.made.rendered], [2, 2]);
  });
});

describe('a factory that moves while a pass reads its template, which gives the thread up, is left to the next pass', () => {
  const passedDuring = (write: Effect.Effect<unknown, unknown, StoreRoot>) =>
    run(Effect.all([reconcileOnce(), Effect.andThen(Effect.yieldNow, write)], { concurrency: 'unbounded' }));

  test('one removed gets no base and no tree back', async () => {
    await filed('press', 'make proof');
    await passedDuring(
      Effect.gen(function* () {
        const door = yield* FactoryDoor;
        yield* door.factories.remove(FactoryName.read('press'));
        yield* door.folder.remove(FactoryName.read('press'));
      }),
    );
    assert.ok(memo.made.rendered > 0, 'the pass had read the factory before it was removed');
    assert.deepEqual([fs.existsSync(treeDir(root, 'press')), fs.existsSync(appliedDir(root, 'press'))], [false, false]);
  });

  test('one whose settings were written is rendered with them by the next, never with those it had', async () => {
    await filed('press', 'make proof');
    const text = () => fs.readFileSync(path.join(treeDir(root, 'press'), 'workflows', 'agents', 'proof-agent.md'), 'utf8');
    await passedDuring(
      Effect.gen(function* () {
        const held = yield* factoryOrNone('press');
        assert.ok(held !== undefined);
        yield* (yield* FactoryDoor).factories.rewrite({ ...held, settings: { proofCommand: 'make sure' } });
      }),
    );
    assert.equal(fs.existsSync(treeDir(root, 'press')), false);
    await run(reconcileOnce());
    assert.ok(text().includes('make sure'), text());
  });
});

describe('a pass of the factory controller makes a reading only where a file changed', () => {
  test('a second pass makes none; a file of the template, then one of an add-on, changed is seen by the next', async () => {
    await filed('press', 'make proof');
    await run(reconcileOnce());
    assert.equal(applied('press')?.reason, 'Rendered', applied('press')?.message);
    const made = { ...memo.made };
    assert.ok(made.checked > 0 && made.assembled === 1 && made.rendered === 1, JSON.stringify(made));
    await run(reconcileOnce());
    assert.deepEqual(memo.made, made, 'no file changed, so nothing was made again');

    changed('mill/workflows/dev/WORKFLOW.md', (text) => `${text}\nOne line more.\n`);
    await run(reconcileOnce());
    assert.equal(applied('press')?.reason, 'ContentChanged');
    assert.deepEqual([memo.made.assembled, memo.made.rendered], [2, 2]);

    changed('add-ons/polish/steps/polish.md', (text) => `${text}\nTwice.\n`);
    await run(reconcileOnce());
    assert.equal(applied('press')?.status, 'False');
    assert.match(applied('press')?.message ?? '', /polish/);
    assert.equal(memo.made.rendered, 3);
  });

  test('two factories with other settings share the assembled template, and each has its own render', async () => {
    await filed('one', 'make one');
    await filed('two', 'make two');
    await run(reconcileOnce());
    assert.deepEqual([memo.made.assembled, memo.made.rendered], [1, 2]);
    for (const name of ['one', 'two']) {
      const text = fs.readFileSync(path.join(treeDir(root, name), 'workflows', 'agents', 'proof-agent.md'), 'utf8');
      assert.ok(text.includes(`make ${name}`), text);
    }
  });
});
