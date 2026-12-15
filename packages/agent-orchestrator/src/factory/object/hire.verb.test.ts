/**
 * A factory's Hires (hire.verb.ts), over the Workflow door's files in a scratch store: one per step offered, named `<workflow>.<step>`;
 * who fills each and where its model came from; a step its file and a hire both fill refused; and two steps whose names join to one,
 * both listed with an error and neither got by it.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit, Schema } from 'effect';
import { Hire } from 'objects';
import { scratch } from 'test-kit/scratch';
import { StoreRoot } from '../../config/root.store.ts';
import { atRevisions } from '../../object/listed.verb.ts';
import { hireNamedIn, hiresOf, type HiringFactory } from './hire.verb.ts';

const home = scratch('nemia-hire-object-');
const repo = scratch('nemia-hire-object-repo-');
const write = (at: string, text: string) => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, text);
};
const wf = path.join(repo, 'workflows');
write(path.join(wf, 'make', 'implement.md'), '---\nkind: step\nplace: git\nmodel: opus\n---\nImplement it.\n');
write(path.join(wf, 'make', 'plan.md'), '---\nkind: step\nplace: git\nagent: reviewer\n---\nPlan it.\n');
write(path.join(wf, 'make', 'review.md'), '---\nkind: step\nplace: git\nagent: reviewer\n---\nReview it.\n');
write(path.join(wf, 'make', 'land.md'), '---\nkind: step\nplace: git\n---\nLand it.\n');
write(path.join(wf, 'agents', 'reviewer.md'), '---\nmodel: sonnet\n---\nYou are reviewer.\n');
write(path.join(wf, 'agents', 'implementer.md'), '---\neffort: high\n---\nYou are implementer.\n');
write(path.join(wf, 'a.b', 'c.md'), '---\nkind: step\nplace: git\n---\nDo c.\n');
write(path.join(wf, 'a', 'b.c.md'), '---\nkind: step\nplace: git\n---\nDo b.c.\n');
write(path.join(wf, 'sets', 'work.md'), '---\nkind: step\nplace: git\nskills: grill-me\n---\nWork.\n');
write(
  path.join(wf, 'gated', 'WORKFLOW.md'),
  '---\ndescription: gated\nsettings:\n  pick:\n    type: string\n    description: the model\n---\n',
);
write(path.join(wf, 'gated', 'build.md'), '---\nkind: step\nplace: git\nmodel: ${{ settings.pick }}\n---\nBuild it.\n');
write(path.join(wf, 'other', 'x.md'), '---\nkind: step\nplace: git\n---\nDo x.\n');

const acme: HiringFactory = {
  name: 'acme',
  hires: { 'make/implement': 'implementer', 'make/review': 'implementer', 'sets/work': 'implementer' },
  workflows: ['make', 'a.b', 'a', 'sets'],
  repo,
};

const hires = await Effect.runPromise(
  Effect.flatMap(atRevisions('Hire', home), (at) => hiresOf(acme, home, '2026-11-01T00:00:00.000Z', at)).pipe(
    Effect.provide(StoreRoot.layer(home)),
  ),
);
const named = (name: string) => hires.find((h) => h.metadata.name === name);

test('one Hire per step of each workflow the factory offers, named <workflow>.<step>, each a Hire of objects', () => {
  assert.deepEqual(hires.map((h) => h.metadata.name).sort(), [
    'a.b.c',
    'a.b.c',
    'make.implement',
    'make.land',
    'make.plan',
    'make.review',
    'sets.work',
  ]);
  for (const h of hires) assert.ok(Schema.is(Hire)(h), h.metadata.name);
  assert.equal(named('make.implement')?.metadata.namespace, 'acme');
});

test('who fills a step: the factory, the step itself, neither, or both, refused', () => {
  assert.equal(named('make.implement')?.status.filled, 'factory');
  assert.equal(named('make.implement')?.status.agent, 'implementer');
  assert.equal(named('make.implement')?.spec.agent, 'implementer');
  assert.equal(named('make.plan')?.status.filled, 'step');
  assert.equal(named('make.plan')?.status.agent, 'reviewer');
  assert.equal(named('make.land')?.status.filled, 'unfilled');
  assert.equal(named('make.review')?.status.filled, 'refused');
  assert.match(named('make.review')?.status.error ?? '', /nemia delete hires\/make\.review -n acme/);
});

test("where a setting came from: the step's own file, its agent's, or the harness's default", () => {
  assert.deepEqual(named('make.implement')?.status.settings.model, { value: 'opus', from: 'step' });
  assert.equal(named('make.implement')?.status.settings.effort.from, 'agent');
  assert.deepEqual(named('make.plan')?.status.settings.model, { value: 'sonnet', from: 'agent' });
  assert.equal(named('make.land')?.status.settings.model.from, 'default');
});

test('two steps whose names join to one are both listed with an error naming the other, and a read by it is Conflict', async () => {
  const both = hires.filter((h) => h.metadata.name === 'a.b.c');
  assert.equal(both.length, 2);
  for (const h of both) {
    assert.match(h.status.error ?? '', /the step c of a\.b/);
    assert.match(h.status.error ?? '', /the step b\.c of a/);
  }
  const refusedAs = async (name: string) => {
    const exit = await Effect.runPromiseExit(hireNamedIn(hires, 'acme', name));
    const failed = Exit.isFailure(exit) ? exit.cause.reasons.find(Cause.isFailReason) : undefined;
    return failed === undefined ? assert.fail('it was not refused') : { tag: failed.error._tag, details: failed.error.details };
  };
  assert.deepEqual(await refusedAs('a.b.c'), {
    tag: 'Conflict',
    details: { kind: 'Hire', name: 'a.b.c', users: ['a.b/c', 'a/b.c'] },
  });
  assert.deepEqual(await refusedAs('make.none'), { tag: 'NotFound', details: { kind: 'Hire', name: 'make.none' } });
  assert.equal((await Effect.runPromise(hireNamedIn(hires, 'acme', 'make.plan'))).metadata.name, 'make.plan');
});

test('a step that sets `skills:` and gets its agent only from the hire carries no error: the read without hires is no row', () => {
  assert.equal(named('sets.work')?.status.error, undefined);
  assert.equal(named('sets.work')?.status.agent, 'implementer');
});

test("a setting the page declares with no default and the factory holds is filled in: the Hire row reads, with the factory's value", async () => {
  const held: HiringFactory = { name: 'held', hires: {}, workflows: ['gated'], repo, settings: { pick: 'opus' } };
  const rows = (f: HiringFactory) =>
    Effect.runPromise(
      Effect.flatMap(atRevisions('Hire', home), (at) => hiresOf(f, home, '2026-11-01T00:00:00.000Z', at)).pipe(
        Effect.provide(StoreRoot.layer(home)),
      ),
    );
  const [read] = await rows(held);
  assert.equal(read?.status.error, undefined);
  assert.deepEqual(read?.status.settings.model, { value: 'opus', from: 'step' });
});

test("a setting the factory's template writes by one of its settings reads from the template, and a plain one from the step", async () => {
  const tree = scratch('nemia-hire-object-tree-');
  const template = scratch('nemia-hire-object-template-');
  write(path.join(tree, 'workflows', 'mill', 'build.md'), '---\nkind: step\nplace: git\nmodel: opus\neffort: high\n---\nBuild it.\n');
  write(
    path.join(template, 'workflows', 'mill', 'build.md'),
    '---\nkind: step\nplace: git\nmodel: ${{ settings.pick }}\neffort: high\n---\nBuild it.\n',
  );
  const made: HiringFactory = {
    name: 'made',
    hires: {},
    workflows: ['mill'],
    tree,
    template: { source: template, version: '0.1.0' },
    repo: undefined,
  };
  const [read] = await Effect.runPromise(
    Effect.flatMap(atRevisions('Hire', home), (at) => hiresOf(made, home, '2026-11-01T00:00:00.000Z', at)).pipe(
      Effect.provide(StoreRoot.layer(home)),
    ),
  );
  assert.deepEqual(read?.status.settings.model, { value: 'opus', from: 'template' });
  assert.equal(read?.status.settings.effort.from, 'step');
});
