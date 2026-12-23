/**
 * `nemia delete runs` and `nemia prune`: the runs a prune names, read in order and each once, and what the api
 * throws in place of an answer that removed nothing. Their arguments refused before any run is read are rows of `REFUSALS`
 * (`command.test.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { notForgottenLine, type Forgot } from './forget.ts';
import type { Pruning } from './prune/prune.ts';
import { parseArgv } from '../command/command.ts';
import { forgetRefusal, PRUNE, pruneRefusal } from './commands.verb.ts';

test('the runs a prune names are read in the order given, each once, beside the switches in any place', () => {
  assert.deepEqual(parseArgv(PRUNE.spec, ['--yes', 'x', '--unmerged', 'y', '--artifacts']), {
    runId: ['x', 'y'],
    yes: true,
    unmerged: true,
    artifacts: true,
  });
  assert.deepEqual(parseArgv(PRUNE.spec, []), {}, 'bare nemia prune names no run: every run');
});

/** What `forget` answers of one run, with nothing done but what `more` says. */
const forgot = (more: Partial<Forgot> & Pick<Forgot, 'kind'>) => ({
  id: 'r-1',
  removed: [],
  handedOff: [],
  gone: [],
  left: [],
  branches: [],
  files: [],
  ...more,
});

/** The class and the details of what the api throws of `data`, or null: the run it names and why, never the words. */
const thrown = (refusal: { _tag: string; details?: unknown } | null | undefined) =>
  refusal && { tag: refusal._tag, details: refusal.details };

test('REFUSED on the api (`refuses`): a removal that removed nothing is thrown naming its run and why — refused and held a Conflict, missing a NotFound', () => {
  const rmRefusal = (f: Forgot) => thrown(forgetRefusal(f));
  const refused = forgot({ kind: 'refused', refusal: 'r-1 has a task in flight: nemia cancel r-1 first.' });
  assert.deepEqual(rmRefusal(refused), { tag: 'Conflict', details: { kind: 'Run', name: 'r-1', causes: [{ reason: 'InFlight' }] } });
  const held = forgot({ kind: 'held', left: [{ path: '/w/r-1/implement', heldBy: 'in use' }], removed: ['/w/r-1/plan'] });
  assert.deepEqual(rmRefusal(held), {
    tag: 'Conflict',
    details: { kind: 'Run', name: 'r-1', causes: [{ reason: 'InUse' }], users: ['in use'] },
  });
  assert.match(notForgottenLine({ ...held, kind: 'held' }), /^r-1 {2}not forgotten:.*nemia delete runs\/r-1 again then\.$/);
  const missing = forgot({ kind: 'missing', files: ['runs/r-1.asks'] });
  assert.deepEqual(rmRefusal(missing), { tag: 'NotFound', details: { kind: 'Run', name: 'r-1' } });
  assert.equal(rmRefusal(forgot({ kind: 'forgotten' })), null);
});

/** What `prune` answers of one run, with nothing found but what `more` says. */
const pruning = (more: Partial<Pruning> & Pick<Pruning, 'kind'>) => ({ id: 'r-1', worktrees: [], left: [], ...more });

test('REFUSED on the api (`refuses`): a prune that removed nothing is thrown as a Conflict, naming its run and why', () => {
  const refusalOf = (p: Pruning) => thrown(pruneRefusal(p));
  assert.deepEqual(refusalOf(pruning({ kind: 'refused', refusal: 'r-1 is not over: nemia cancel r-1 first.' })), {
    tag: 'Conflict',
    details: { kind: 'Run', name: 'r-1', causes: [{ reason: 'NotPrunable' }] },
  });
  assert.deepEqual(refusalOf(pruning({ kind: 'nothing', nothing: 'no worktree of it is left' })), {
    tag: 'Conflict',
    details: { kind: 'Run', name: 'r-1', causes: [{ reason: 'NothingToPrune' }] },
  });
  const beside = pruning({ kind: 'nothing', nothing: 'no worktree of it is left', beside: { entries: 1, at: '/r/beside' } });
  assert.equal(refusalOf(beside), null, 'files were moved, so it is answered');
  assert.equal(refusalOf(pruning({ kind: 'nothing', left: [{ path: '/w/r-1', beside: 'a process works in it' }] })), null);
  assert.equal(refusalOf(pruning({ kind: 'pruned', worktrees: [{ path: '/w/r-1/plan', bytes: 10 }] })), null);
});
