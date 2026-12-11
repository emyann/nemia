/**
 * The store's refusal of a root its steps' permission rules cannot carry (`storeRootRefusal`): asked of each local step whose first filing
 * names a folder under the store in a rule, by the character its harness's rules cannot carry, and in the store's words.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { StepSpec } from '../step/step.ts';
import { storeRootRefusal } from './store-root.ts';

const IMPLEMENT = { name: 'implement', kind: 'step' as const, after: [] } as unknown as StepSpec;
const REVIEW = { name: 'review', kind: 'step' as const, after: ['implement'] } as unknown as StepSpec;
const TRIAGE = { name: 'triage', kind: 'step' as const, after: [], reads: ['inbox'] } as unknown as StepSpec;

/** The refusal of `steps` in a store at `root`, its run's artifacts folder and inbox under it. */
const refusal = (root: string, steps: readonly StepSpec[]) =>
  storeRootRefusal(root, steps, { runArtifacts: path.join(root, 'runs', 'r', 'artifacts'), inbox: path.join(root, 'inbox') });

test("REFUSED: a `(` in the root, under a step after another, in the store's words naming WF_ROOT, its value, the `(` and the fix", () => {
  const why = refusal('/srv/my wf (old)', [IMPLEMENT, REVIEW]) ?? '';
  assert.match(why, /^review: /);
  assert.match(why, /the artifacts folders of the steps before it/);
  assert.ok(why.includes('WF_ROOT=/srv/my wf (old) '), why);
  assert.match(why, /cannot carry the "\(" in it/);
  assert.match(why, /\nSet WF_ROOT to a directory/);
  assert.match(why, /like WF_ROOT=\/srv\/wf/);
  assert.match(why, /move the store's folder there first/);
  assert.doesNotMatch(why ?? '', /is not a list of permission rules|Mount a folder/);
});

test('REFUSED: a step after another is given their folders, and one that reads the inbox the inbox', () => {
  const review = refusal('/srv/wf?', [IMPLEMENT, REVIEW]) ?? '';
  assert.match(review, /^review: /);
  assert.match(review, /the artifacts folders of the steps before it/);
  const triage = refusal('/srv/wf[1]', [TRIAGE]) ?? '';
  assert.match(triage, /^triage: /);
  assert.match(triage, /would be given the inbox/);
  assert.match(triage, /cannot carry the "\[" in it/);
});

test('a root every rule carries, a space, a comma and braces in it, starts the same steps', () => {
  assert.equal(refusal('/srv/my wf,{a}', [IMPLEMENT, REVIEW, TRIAGE]), undefined);
});

test('a step whose filing names nothing under the store in a rule is let through, whatever the root: alone, on codex, on a remote agent', () => {
  assert.equal(refusal('/srv/wf*', [IMPLEMENT]), undefined);
  assert.equal(refusal('/srv/wf*', [{ ...REVIEW, harness: 'codex' }]), undefined);
  assert.equal(refusal('/srv/wf*', [IMPLEMENT, { ...REVIEW, harness: 'codex' }, { ...TRIAGE, harness: 'a2a:x' }]), undefined);
});

test("REFUSED: a `(` in the root, for a lone step of a run given inputs, names the run's inputs folder; given none, the same step starts", () => {
  const root = '/srv/my wf (old)';
  const t = { runArtifacts: path.join(root, 'runs', 'r', 'artifacts'), inbox: path.join(root, 'inbox') };
  assert.match(
    storeRootRefusal(root, [IMPLEMENT], { ...t, inputs: path.join(root, 'runs', 'r', 'inputs') }) ?? '',
    /^implement: its harness would be given the run's inputs folder by a permission rule naming a path under the store, WF_ROOT=\/srv\/my wf \(old\)/,
  );
  assert.equal(storeRootRefusal(root, [IMPLEMENT], t), undefined);
  assert.equal(
    storeRootRefusal(root, [{ ...IMPLEMENT, harness: 'codex' }], { ...t, inputs: path.join(root, 'runs', 'r', 'inputs') }),
    undefined,
  );
});
