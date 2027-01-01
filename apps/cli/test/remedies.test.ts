/**
 * What blocks and its ways out, from the write to the last read, on a throwaway store served by the api (`served.ts`) whose passes are
 * `nemia tick`, one run of a workflow that is one wait node: a False written by `nemia condition --remedies` with a label to choose and a
 * recheck; read back from `nemia decide`, its commands in order and the first way out recommended, and from the port's tools, each command
 * a call with its arguments; the two commands typed, the label set and another try asked; and the try before serving the same record, no
 * longer to be acted on, while the run goes on and once it has ended. And what `nemia condition` refuses before it asks anything, exit 2.
 */
import { plantFactory } from 'agent-orchestrator/testing';
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import type { Decidable, Run, StepRead } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const REPO = scratch('nemia-remedies-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: REPO });
execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: REPO });

const store = await servedStore(
  'nemia-remedies-',
  (root) => {
    const tree = path.join(root, 'factories', 'acme', 'tree');
    plantFactory(
      root,
      'acme',
      JSON.stringify({ volumes: [{ path: REPO, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
    );
    write(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['waits'], hires: {} }));
    write(path.join(tree, 'workflows', 'waits', 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
    write(path.join(tree, 'workflows', 'waits', 'ready.md'), '---\nkind: wait\nwaitsFor: [labelled]\n---\n');
  },
  { HKB_REPO: REPO },
);
afterAll(store.stop);

/** What `argv` printed, its exit 0. */
const nemia = async (...argv: string[]) => {
  const said = await store.nemia(argv);
  assert.equal(said.code, 0, `${argv.join(' ')}: ${said.out}${said.err}`);
  return said.out;
};

/** The port's client with the person's own credential, as a coding agent of theirs holds it. */
const port = new Client({ name: 'remedies-test', version: '1.0.0' });
const authorization = `Bearer ${fs.readFileSync(path.join(store.root, 'credential'), 'utf8').trim()}`;
await port.connect(new StreamableHTTPClientTransport(new URL('/mcp', store.url), { requestInit: { headers: { authorization } } }));
afterAll(() => port.close());

/** What the port's tool `name` answers, read as the object it is. */
const called = async (name: string, given: Record<string, unknown>) => {
  const { isError, content } = await port.callTool({ name, arguments: given });
  const text = content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('');
  assert.notEqual(isError, true, `${name}: ${text}`);
  return JSON.parse(text) as unknown;
};

/** The run's decision once `nemia tick` leaves it to a person, twenty passes at most. */
async function decided(id: string) {
  for (let pass = 0; pass < 20; pass++) {
    await nemia('tick');
    const decision = (await called('decide', { runId: id })) as Partial<Decidable>;
    if (decision.blockers !== undefined) return decision.blockers;
  }
  return assert.fail(`${id} never waits on a person`);
}

/** The first try of `ready` as the step's own read serves it. */
const firstTry = async (id: string) => {
  const step = (await called('step', { runId: id, step: 'ready' })) as StepRead;
  return step.tries?.[0]?.check;
};

test('a False with its ways out is read back from the decision, acted on, and kept with the try it was written for', async () => {
  const id = /^(\S+)\s/.exec(await nemia('start', 'Ship it.', '--workflows', 'waits', '--factory', 'acme'))?.[1] ?? '';
  await nemia('tick');
  const v = (value: string) => ({ value });
  const labelled = {
    name: 'Label it and check again',
    acts: [
      { command: 'label', args: { resource: v(`runs/${id}`), labels: { choice: ['release=minor', 'release=patch'] } } },
      { command: 'retry', args: { runId: v(id), step: v('ready'), mode: v('recheck') } },
    ],
  };
  const given = JSON.stringify([labelled, { name: 'Ask', hint: 'Ask who ships.' }]);
  const says = ['--status', 'False', '--reason', 'Unlabelled', '--message', 'No release label.'];
  await nemia('condition', id, 'ready', 'labelled', ...says, '--remedies', given);

  const [stopped] = await decided(id);
  assert.deepEqual(
    [stopped?.step, stopped?.check, stopped?.blocker.reason, stopped?.blocker.message, stopped?.blocker.pressable],
    ['ready', 'labelled', 'Unlabelled', 'No release label.', true],
  );
  const first = stopped?.blocker.remedies[0];
  assert.ok(first && 'acts' in first);
  const [label, recheck] = first.acts;
  const { namespace } = (JSON.parse(await nemia('get', `runs/${id}`, '-o', 'json')) as Run).metadata;
  assert.deepEqual(label?.call, {
    tool: 'label',
    arguments: { namespace, resource: 'runs', name: id },
    fill: [{ key: 'labels', choice: ['release=minor', 'release=patch'], item: true }],
  });
  assert.deepEqual(recheck?.call, { tool: 'retry', arguments: { namespace, name: id, step: 'ready', mode: 'recheck' }, fill: [] });

  const screen = await nemia('decide', id);
  const places = ['No release label.', `${first.name}  (recommended)`, label.line, recheck.line, 'Ask who ships.'].map((words) =>
    screen.indexOf(words),
  );
  assert.ok(places[0] !== -1, screen);
  assert.deepEqual(
    places,
    [...places].sort((a, b) => a - b),
    screen,
  );

  assert.equal(label.line, `nemia label runs/${id} '<release=minor|release=patch>'`);
  await nemia('label', `runs/${id}`, 'release=minor');
  await called(recheck.call.tool, recheck.call.arguments);
  await nemia('tick');
  const run = JSON.parse(await nemia('get', `runs/${id}`, '-o', 'json')) as Run;
  assert.equal(run.metadata.labels?.release, 'minor');
  assert.equal(run.status.steps[0]?.current?.try, 2);

  const kept = { ...stopped?.blocker, pressable: false };
  const earlier = await firstTry(id);
  assert.deepEqual([earlier?.blocker, earlier?.condition?.remedies?.[0]], [kept, labelled]);
  await nemia('cancel', id);
  await nemia('tick');
  assert.deepEqual((await firstTry(id))?.blocker, kept, 'and once the run has ended');
});

test('remedies that are no JSON of their form, beside a status other than False, or with no step to stop are refused before anything is asked', async () => {
  const one = JSON.stringify([{ name: 'Ask', hint: 'Ask who ships.' }]);
  for (const argv of [
    ['r-1', 'ready', 'labelled', '--status', 'False', '--remedies', '[{'],
    ['r-1', 'ready', 'labelled', '--status', 'False', '--remedies', '[]'],
    ['r-1', 'ready', 'labelled', '--status', 'True', '--remedies', one],
    ['r-1', 'worktree', '--status', 'False', '--remedies', one],
  ]) {
    const { code, err } = await store.nemia(['condition', ...argv]);
    assert.equal(code, 2, argv.join(' '));
    assert.match(err, /--remedies/);
  }
});
