/**
 * A takeover's plan, row by row: the workflows the template adds and drops, each hire it changes, the revisions policy before and after,
 * the store's rules it leaves unread with the line that writes them into the tree, the runs waiting or in flight by the policy after,
 * and the cards and schedules it would strand. Its refusals are laws of `contracts/adopt.contract.ts`, not rows here; and the values of the
 * harness settings the factory taken over keeps, which that contract's law reads by their keys alone, the values being unjudged.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Factory } from '../factory/factory.ts';
import { adopted, adoptLines, adoptPlan, type Adoption } from './adopt.ts';

/** A hand-made factory offering `a` and `b`, hiring `p` into `a/x`, scheduling `a`. */
const made: Factory = {
  name: 'f',
  volumes: [{ path: '/r', readOnly: false }],
  workflows: ['a', 'b'],
  hires: { 'a/x': 'p' },
  schedules: { a: { cron: '0 9 * * *', brief: 'daily', since: '2026-11-03T00:00:00.000Z' } },
};

/** A template's render offering `a` and `c`, hiring `q` into `a/x` and `r` into `c/y`. */
const adoption = (over: Partial<Adoption> = {}) => ({
  wiring: { workflows: ['a', 'c'], hires: { 'a/x': 'q', 'c/y': 'r' } },
  cards: [],
  leftovers: { base: null, tree: null },
  written: { base: 'sha256:r', tree: 'sha256:r' },
  ...over,
});

/** A factory with no instruction and no rules of its own. */
const NO_WORDS = { instruction: false, rules: null };

describe("a takeover's plan, row by row", () => {
  test('the workflows added and dropped, and each hire added, dropped or changed', () => {
    const plan = adoptPlan(made, adoption(), [], NO_WORDS, []);
    assert.deepEqual(plan.workflows, { added: ['c'], dropped: ['b'], kept: ['a'] });
    assert.deepEqual(plan.hires, [
      { step: 'a/x', kind: 'changed', was: 'p', now: 'q' },
      { step: 'c/y', kind: 'added', now: 'r' },
    ]);
    assert.deepEqual(adoptPlan(made, adoption({ wiring: { workflows: ['a'], hires: {} } }), [], NO_WORDS, []).hires, [
      { step: 'a/x', kind: 'dropped', was: 'p' },
    ]);
  });
  test('what stays: the repositories, the schedules, whether it keeps an instruction, and its volumes', () => {
    const plan = adoptPlan({ ...made, instruction: { store: true } }, adoption(), [], { instruction: true, rules: null }, []);
    assert.deepEqual(plan.kept, { schedules: ['a'], instruction: true, volumes: ['/r:rw'], settings: [] });
    const mounting = adoptPlan({ ...made, volumes: [...made.volumes, { path: '/notes', readOnly: true }] }, adoption(), [], NO_WORDS, []);
    assert.deepEqual(mounting.kept.volumes, ['/notes:ro', '/r:rw']);
    assert.ok(adoptLines(mounting, 'sha256:d', 'adopt').some((l) => l.includes('(/notes:ro, /r:rw)')));
    const set = adoptPlan({ ...made, harnessSettings: { claude: { attribution: false } } }, adoption(), [], NO_WORDS, []);
    assert.deepEqual(set.kept.settings, ['claude.attribution']);
    assert.ok(adoptLines(set, 'sha256:d', 'adopt').some((l) => l.includes('its harness settings (claude.attribution)')));
  });
  test('the settings dropped are named, on a line only where there is one', () => {
    const lines = adoptLines(adoptPlan(made, adoption(), [], NO_WORDS, ['lost', 'old']), 'sha256:d', 'adopt');
    assert.ok(lines.includes('settings dropped: lost, old'));
    assert.ok(!adoptLines(adoptPlan(made, adoption(), [], NO_WORDS, []), 'sha256:d', 'adopt').some((l) => l.includes('dropped')));
  });
  test('the revisions policy before and after: pinned by default, follow where the wiring says it', () => {
    const plan = adoptPlan(made, adoption({ wiring: { workflows: ['a'], hires: {}, revisions: 'follow' } }), [], NO_WORDS, []);
    assert.deepEqual(plan.revisions, { was: 'pinned', now: 'follow' });
    assert.ok(adoptLines(plan, 'sha256:d', 'adopt').some((l) => l.includes('pinned → follow')));
  });
  test("the store's rules are said unread, with the line that writes them into the tree", () => {
    const lines = adoptLines(adoptPlan(made, adoption(), [], { ...NO_WORDS, rules: '/s/factories/f/RULES.md' }, []), 'sha256:d', 'adopt');
    assert.ok(lines.some((l) => l.includes('nemia factory words f --rules /s/factories/f/RULES.md')));
    assert.ok(
      !adoptLines(adoptPlan(made, adoption(), [], NO_WORDS, []), 'sha256:d', 'adopt').some((l) => l.includes('nemia factory words')),
    );
  });
  test('the runs waiting or in flight are counted under the policy after', () => {
    const plan = adoptPlan(made, adoption({ wiring: { workflows: ['a'], hires: {}, revisions: 'follow' } }), ['r2', 'r1'], NO_WORDS, []);
    assert.deepEqual(plan.runs, { ids: ['r1', 'r2'], policy: 'follow' });
  });
  test('a started card is not stranded, nor one naming no workflow; one filed for a dropped workflow is', () => {
    const cards = [
      { name: 'done', workflow: 'b', started: true },
      { name: 'loose', workflow: null, started: false },
      { name: 'kept', workflow: 'a', started: false },
      { name: 'left', workflow: 'b', started: false },
    ];
    const plan = adoptPlan({ ...made, schedules: {} }, adoption({ cards }), [], NO_WORDS, []);
    assert.deepEqual(
      plan.stranded.cards.map((c) => c.name),
      ['left'],
    );
    assert.deepEqual(plan.stranded.schedules, []);
  });
  test('a schedule of a dropped workflow is stranded, and the plan then offers no adopt line', () => {
    const plan = adoptPlan({ ...made, schedules: { b: { cron: '0 9 * * *', brief: 'b', since: 'x' } } }, adoption(), [], NO_WORDS, []);
    assert.deepEqual(plan.stranded.schedules, ['b']);
    const lines = adoptLines(plan, 'sha256:d', 'nemia factory adopt f');
    assert.ok(!lines.some((l) => l.includes('nemia factory adopt f')));
    assert.ok(lines.some((l) => l.includes('nemia delete schedules/b -n f')));
  });
  test('a plan that strands nothing carries its digest and the adopt line', () => {
    const lines = adoptLines(adoptPlan(made, adoption(), [], NO_WORDS, []), 'sha256:d', 'nemia factory adopt f --plan sha256:d');
    assert.ok(lines.some((l) => l.includes('sha256:d')));
    assert.ok(lines.some((l) => l.includes('nemia factory adopt f --plan sha256:d')));
  });
});

test('the factory taken over keeps its harness settings whole, each value as it was', () => {
  const harnessSettings = { claude: { attribution: { commit: '', pr: '' }, language: 'french' } };
  const kept = adopted({ ...made, harnessSettings }, { workflows: ['a'], hires: {} }, { source: 't', version: '1.0.0' }, '/t', {});
  assert.deepEqual(kept.harnessSettings, { claude: { attribution: { commit: '', pr: '' }, language: 'french' } });
});
