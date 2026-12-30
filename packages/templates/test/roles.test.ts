/**
 * The access sdlc ships: sdlc applied and rendered, every call its agents, programs and nodes make today judged granted by the
 * roles bound to them (`boundGrantsFor`, `grantOf`), so a factory made from it records no ungranted call; and a copy of it whose role
 * names what the api does not serve is refused where a template is applied, nothing filed.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { scratch } from 'test-kit/scratch';
import { atStore } from 'agent-orchestrator/testing';
import { boundGrantsFor, FACTORY_ADD, grantOf, type GrantCaller, type GrantRequest } from 'agent-orchestrator';
import { copyOf, handled, renderedSdlc, SDLC, storeEnv } from './template.ts';

type Subject = Extract<GrantCaller, { kind: 'subject' }>;

const FACTORY = 'sdlc';

/** A request of `verb` on `resource` in `factory`, as the route of the api hands it. */
const call = (verb: GrantRequest['verb'], resource: string, subresource: string | null = null, factory: string | null = FACTORY) =>
  ({ verb, resource, subresource, name: null, factory, run: factory === null ? null : 'run-1' }) satisfies GrantRequest;

const agent = (name: string, step: string | null = 'design') =>
  ({ kind: 'subject', holds: 'agent', name, factory: FACTORY, run: 'run-1', step, workflow: 'build' }) satisfies Subject;
const program = (name: string) =>
  ({ kind: 'subject', holds: 'program', name, factory: FACTORY, run: null, step: null, workflow: null }) satisfies Subject;

/** The reads every caller of the team makes: health, discovery, stats, runs and cards in the factory and across the store. */
const READS = [
  call('get', 'health', null, null),
  call('get', 'discovery', null, null),
  call('get', 'stats', null, null),
  call('list', 'runs'),
  call('watch', 'runs'),
  call('list', 'runs', null, null),
  call('get', 'runs', null, null),
  call('get', 'runs'),
  call('list', 'cards'),
  call('list', 'cards', null, null),
  call('get', 'cards'),
  call('list', 'events'),
  call('list', 'events', null, null),
];

/** What the team reads of the factory's own access, and of the store besides. */
const MORE_READS = [
  call('list', 'rolebindings'),
  call('list', 'programs'),
  call('list', 'schedules'),
  call('list', 'factories', null, null),
  call('get', 'factories'),
  call('get', 'pause', null, null),
  call('get', 'daemon', null, null),
];

/** Each caller of the team with the calls it makes today: what its fences allow and its programs and nodes run. */
const CALLS: ReadonlyArray<readonly [string, GrantCaller, readonly GrantRequest[]]> = [
  ...['seldon', 'agora', 'iris'].map(
    (name) => [`agent ${name}`, agent(name), [...READS, ...MORE_READS, call('get', 'runs', 'steps'), call('create', 'proposals')]] as const,
  ),
  ['agent grace', agent('grace', 'implement'), [...READS, ...MORE_READS]],
  ...['github'].map(
    (name) =>
      [
        `program ${name}`,
        program(name),
        [
          call('get', 'health', null, null),
          call('get', 'discovery', null, null),
          call('get', 'factories'),
          call('list', 'runs'),
          call('watch', 'runs'),
          call('get', 'runs', null, null),
          call('update', 'runs', 'conditions'),
          call('get', 'runs', 'steps'),
          call('create', 'runs', 'refresh'),
          call('create', 'runs', 'exec'),
        ],
      ] as const,
  ),
];

describe('sdlc, applied and rendered, grants each call its steps, programs and nodes make today', () => {
  type Bound = Awaited<ReturnType<typeof bound>>;
  const bound = async (store: string) => ({
    inFactory: await atStore(store, boundGrantsFor(FACTORY)),
    storeWide: await atStore(store, boundGrantsFor(null)),
  });
  const held = {} as { grants: Bound };

  beforeAll(async () => {
    held.grants = await bound((await renderedSdlc([], 'github')).store);
  }, 120_000);

  for (const [who, caller, requests] of CALLS)
    for (const request of requests)
      test(`${who}: ${request.verb} ${request.resource}${request.subresource === null ? '' : `/${request.subresource}`} ${request.factory === null ? 'store-wide' : 'in its factory'}`, () => {
        const answer = grantOf(request, caller, request.factory === null ? held.grants.storeWide : held.grants.inFactory);
        assert.equal(answer.decision, 'granted');
      });

  test('REFUSED: grace deletes a run, which no role of the team grants her', () => {
    assert.equal(grantOf(call('delete', 'runs'), agent('grace', 'implement'), held.grants.inFactory).decision, 'ungranted');
  });

  test('REFUSED: grace asks a run to merge its base, which only the programs are granted', () => {
    assert.equal(grantOf(call('create', 'runs', 'refresh'), agent('grace', 'implement'), held.grants.inFactory).decision, 'ungranted');
  });

  test('REFUSED: grace asks for a line in a run, which only the landing programs are granted', () => {
    assert.equal(grantOf(call('create', 'runs', 'exec'), agent('grace', 'implement'), held.grants.inFactory).decision, 'ungranted');
  });

  test('REFUSED: an agent that holds the name of a program updates a run condition, which only the programs are granted', () => {
    assert.equal(grantOf(call('update', 'runs', 'conditions'), agent('land'), held.grants.inFactory).decision, 'ungranted');
  });

  test('REFUSED: a read-only agent creates a card, which no role of the team grants it', () => {
    assert.equal(grantOf(call('create', 'cards'), agent('seldon'), held.grants.inFactory).decision, 'ungranted');
  });
});

describe('a template whose role is malformed', () => {
  test('REFUSED: a role naming a resource the api does not serve, at its file, and nothing is filed', async () => {
    const env = storeEnv(scratch('nemia-roles-'));
    const repo = path.join(scratch('nemia-roles-repo-'), 'repo');
    fs.mkdirSync(repo, { recursive: true });
    spawnSync('git', ['init', '-q'], { cwd: repo, env });
    const bad = copyOf(SDLC, { 'roles/proposer/role.yaml': (text) => text.replace('[proposals]', '[nosuch]') });
    await assert.rejects(handled(env, FACTORY_ADD, ['bad', '--template', bad, '--volume', `${repo}:rw`]), (err: Error) =>
      ['roles/proposer/role.yaml', 'spec', 'rules', 'resources', 'nosuch'].every((word) => err.message.includes(word)),
    );
    const store = env.WF_ROOT ?? '';
    const filed = fs.existsSync(store) ? (fs.readdirSync(store, { recursive: true }) as string[]) : [];
    assert.deepEqual(
      filed.filter((entry) => entry.split(path.sep).includes('bad')),
      [],
      'no folder of the factory bad was made',
    );
  });
});
