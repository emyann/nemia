/**
 * What the sidebar lists and says (src/lib/sidebar.ts): which factories it lists (`sidebarFactories`), what a run of the store-wide read
 * counts as (`sidebarRunsOf`), and the line under her name (`herLine`). The grouping of those runs by factory is proved by
 * `contracts/factory-signs.contract.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { herLine } from '../src/lib/nemia.ts';
import { sidebarFactories, sidebarRunsOf } from '../src/lib/sidebar.ts';
import { filed } from './markup.fixture.ts';
import { listed, summary, waitingRun } from './run.fixture.ts';

const names = (items: readonly { name: string }[]) => items.map((item) => item.name);

describe("sidebarFactories: the factories the sidebar lists, then the page's own when they leave it out, never twice", () => {
  const factories = [filed('default', { default: true, workflows: null }), filed('nemia'), filed('quay')];
  const counts = (finished: number) => ({ counts: { waiting: 0, inFlight: 0, onParts: 0, finished } });
  test("named factories only, in the api's order, the page's appended where they leave it out and a factory has it", () => {
    assert.deepEqual(names(sidebarFactories(factories, undefined, undefined)), ['nemia', 'quay']);
    assert.deepEqual(names(sidebarFactories(factories, undefined, 'quay')), ['nemia', 'quay']);
    assert.deepEqual(names(sidebarFactories(factories, undefined, 'default')), ['nemia', 'quay', 'default']);
    assert.deepEqual(names(sidebarFactories(factories, undefined, 'gone')), ['nemia', 'quay']);
    assert.equal(sidebarFactories(factories, undefined, 'default').at(-1)?.default, true, 'the default factory, said so');
  });
  test('a default factory that holds a run is not listed once a factory is named', () => {
    assert.deepEqual(names(sidebarFactories(factories, counts(1), undefined)), ['nemia', 'quay']);
  });
  test('with no factory named, the default one is listed while it holds a run, and not while it holds none', () => {
    const alone = [filed('default', { default: true, workflows: null })];
    assert.deepEqual(names(sidebarFactories(alone, counts(1), undefined)), ['default']);
    assert.deepEqual(sidebarFactories(alone, counts(0), undefined), []);
  });
  test('REFUSED: nothing is listed while an answer it needs is unread, though the page sits in the default factory', () => {
    const alone = [filed('default', { default: true, workflows: null })];
    assert.deepEqual(sidebarFactories(alone, undefined, 'default'), [], "the default's light answer unread");
    assert.deepEqual(sidebarFactories(undefined, counts(1), 'default'), [], 'the factories unread');
    assert.deepEqual(
      names(sidebarFactories([...alone, filed('nemia')], undefined, undefined)),
      ['nemia'],
      'a named factory waits for no light answer',
    );
  });
});

describe('sidebarRunsOf: what each run of the store-wide read counts as', () => {
  const waiting = waitingRun(
    summary([['plan', 'awaiting approval']], { id: 'w', factory: 'nemia', moving: false, waitingOnYou: ['plan'] }),
  );
  const moving = (id: string, state: Parameters<typeof summary>[0][number][1], factory: string | null = 'nemia') =>
    listed(summary([['build', state]], { id, factory }));
  const rowOf = (inFlight: Parameters<typeof sidebarRunsOf>[0]['inFlight']) => sidebarRunsOf({ waiting: [waiting], inFlight, onParts: [] });
  test('each run stands once, by the list the api answers it in: waiting, in flight or on its parts', () => {
    const rows = sidebarRunsOf({ waiting: [waiting], inFlight: [moving('a', 'checking')], onParts: [moving('p', 'waiting')] });
    assert.deepEqual(
      rows.map((row) => [row.factory, row.stands]),
      [
        ['nemia', 'waits'],
        ['nemia', 'flies'],
        ['nemia', 'onParts'],
      ],
    );
  });
  test('a step working or checked is a session at work; one that asks a person, or whose check waits on a condition, is not', () => {
    assert.equal(rowOf([moving('a', 'running (working)')])[1]?.working, true);
    assert.equal(rowOf([moving('a', 'checking')])[1]?.working, true);
    assert.equal(rowOf([moving('a', 'awaiting approval')])[1]?.working, false);
    assert.equal(rowOf([moving('a', 'checking, on a condition')])[1]?.working, false);
    assert.equal(rowOf([])[0]?.working, false, 'a run that only waits at its gate');
  });
  test('REFUSED: a run called off is not at work, nor one the list could not judge', () => {
    const calledOff = { ...moving('c', 'checking'), cancelledAt: '2026-12-01T10:00:00Z' };
    assert.equal(rowOf([calledOff])[1]?.working, false);
    const unjudged = { id: 'u', factory: 'nemia', unjudged: 'unreadable' } satisfies Parameters<
      typeof sidebarRunsOf
    >[0]['inFlight'][number];
    assert.equal(rowOf([unjudged])[1]?.working, false);
  });
  test("a run naming no factory is the default factory's", () => {
    assert.equal(rowOf([moving('d', 'checking', null)])[1]?.factory, null);
  });
});

test('herLine: her role and her session, up unless she is down or resting', () => {
  const up = { down: false, resting: false };
  const edit = [{ factory: 'mill', binding: 'nemia', role: 'edit' }];
  assert.equal(herLine(edit, up), 'Edit · up');
  assert.equal(herLine([], { down: true, resting: false }), 'Off · down');
  assert.equal(herLine([{ ...edit[0], role: 'admin' }], { down: false, resting: true }), 'Admin · resting');
});
