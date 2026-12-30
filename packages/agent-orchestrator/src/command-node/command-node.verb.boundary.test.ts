/**
 * What each ended command try of a run printed last (`commandPrinted`): read only for the command nodes' tries that ended with an
 * exit code, a line from the end of each stream, and a task whose stream the engine refuses left unread. And the line of a node whose
 * script is missing (`sayingOnFailure`), run by the real shell: what it prints last on stderr is what that summary quotes.
 */
import { describe, test } from 'vitest';
import { Effect } from 'effect';
import { spawnSync } from 'node:child_process';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import type { Engine } from '../runtime-client.ts';
import type { Views } from '../summary/reads.verb.ts';
import type { StepSpec } from '../step/step.ts';
import { run as aRun } from '../../test/assessed.ts';
import { type Brought, failingWith, sayingOnFailure, scriptGoneWords, scriptsNamed } from '../script-gone/script-gone.ts';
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

  test('a stream the engine refuses leaves its task unread', async () => {
    const e = engineOf({ 't-now.stdout': new Error('gone') }, []);
    const read = await commandPrinted(e, record(), [approve], viewsOf({ 't-now': 0 }));
    assert.equal(read.has('t-now'), false);
  });
});

/** `line` run by `sh` over a carried folder that holds nothing: its exit, and the last line of its stderr. */
const shell = (line: string) => {
  const env = { ...process.env, WF_CARRIED_FILES: scratch('wf-script-gone-') };
  const { status, stderr } = spawnSync('sh', ['-c', line], { encoding: 'utf8', env });
  return { status, last: stderr.trimEnd().split('\n').at(-1) ?? '' };
};

/** `line` as it is filed for the step `sign`, brought by `by`, where a script it names is missing, run by `sh`. */
const ran = (line: string, by: Brought) => shell(sayingOnFailure(line, scriptGoneWords('sign', scriptsNamed(line), by)));

describe('a line whose script is missing, run by the shell', () => {
  test('it exits with its own code, and names the script, the step and the add-on last', () => {
    const { status, last } = ran('cat "$WF_CARRIED_FILES/sign.ts" || exit 7', { addOn: "o'notary" });
    assert.equal(status, 7);
    for (const name of ['sign.ts', 'step sign', "o'notary"]) assert.ok(last.includes(name), last);
  });
  test('with no add-on bringing the step, it says one that did was detached or changed', () => {
    const { status, last } = ran('node "$WF_CARRIED_FILES/sign.ts"', 'none');
    assert.notEqual(status, 0);
    assert.match(last, /detached/);
  });
  test('with a fallback of its own it exits 0 and says nothing', () => {
    assert.deepEqual(ran('cat "$WF_CARRIED_FILES/sign.ts" 2>/dev/null || true', { addOn: 'notary' }), { status: 0, last: '' });
  });
  test('the line in place of a condition script that is missing says so and exits 1', () => {
    const { status, last } = shell(failingWith(scriptGoneWords('pick', [{ variable: 'WF_WORKFLOW_FILES', file: 'pick.ts' }], 'unknown')));
    assert.equal(status, 1);
    assert.match(last, /pick\.ts/);
    assert.doesNotMatch(last, /No add-on/, 'nothing is claimed of the add-ons where they were not read');
  });
});
