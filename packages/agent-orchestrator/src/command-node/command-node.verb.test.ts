/**
 * What each ended command try of a run printed last (`commandPrinted`): read only for the command nodes' tries that ended with an
 * exit code, a line from the end of each stream, and a stream the engine refuses kept as a sentence, which a read of the run does not keep.
 */
import { describe, test } from 'vitest';
import { Effect } from 'effect';
import assert from 'node:assert/strict';
import type { Engine } from '../runtime-client.ts';
import type { Views } from '../summary/reads.verb.ts';
import type { StepSpec } from '../step/step.ts';
import { run as aRun } from '../../test/assessed.ts';
import { commandPrinted } from './command-node.verb.ts';

const approve = { name: 'approve', kind: 'step' as const, after: [], body: '', run: 'node approve.ts' } as unknown as StepSpec;
const review = { name: 'review', kind: 'step' as const, after: [], body: '' } as unknown as StepSpec;

const viewsOf = (exits: Record<string, number | null>) =>
  new Map(Object.entries(exits).map(([id, exitCode]) => [id, { state: { attempts: [{ exitCode }] } }])) as unknown as Views;

/** An engine whose `output` answers from `streams` (`<task>.<stream>`), refuses a stream it has an Error for, and notes each read. */
const engineOf = (streams: Record<string, string | Error>, reads: string[]) =>
  ({
    output: (id: string, stream: string) => {
      reads.push(`${id}.${stream}`);
      const said = streams[`${id}.${stream}`];
      return said instanceof Error ? Effect.fail(said) : Effect.succeed(said ?? '');
    },
  }) as unknown as Engine;

describe('commandPrinted: the last line of each stream of the ended command tries', () => {
  const record = () => {
    const r = aRun({ approve: 't-now', review: 't-session' });
    r.steps.approve = { ...r.steps.approve, tries: [{ taskId: 't-before' }] } as never;
    return r;
  };

  test('only a command node ended tries are read, each stream by its last line', async () => {
    const reads: string[] = [];
    const e = engineOf({ 't-now.stdout': 'noise\napprove: committed 3 \n\n', 't-before.stderr': 'refused\n' }, reads);
    const read = await commandPrinted(e, record(), [approve, review], viewsOf({ 't-now': 0, 't-before': 1, 't-session': 0 }));
    assert.deepEqual([...read.keys()].sort(), ['t-before', 't-now']);
    assert.deepEqual(read.get('t-now'), { stdout: 'approve: committed 3', stderr: undefined });
    assert.deepEqual(read.get('t-before'), { stdout: undefined, stderr: 'refused' });
    assert.ok(!reads.some((id) => id.startsWith('t-session')), 'a session step is not read');
  });

  test('a try that has not ended with an exit code is not read', async () => {
    const reads: string[] = [];
    const read = await commandPrinted(engineOf({}, reads), record(), [approve], viewsOf({ 't-now': null }));
    assert.equal(read.size, 0);
    assert.deepEqual(reads, []);
  });

  test('a stream the engine refuses leaves its task a sentence', async () => {
    const e = engineOf({ 't-now.stdout': new Error('gone') }, []);
    const read = await commandPrinted(e, record(), [approve], viewsOf({ 't-now': 0 }));
    assert.equal(typeof read.get('t-now'), 'string');
  });
});
