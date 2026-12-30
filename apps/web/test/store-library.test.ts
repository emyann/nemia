/**
 * The store's library as the board reads it (`src/lib/api/storeLibrary.ts`): every kind's items in one list, each with its origin and
 * the factories that use it, what a factory may still add from it, and the agents a harness keeps that it may import.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { AgentSource, McpServer, Place } from 'objects';
import { importablesOf, libraryItemsOf, type LibraryItem } from '../src/lib/api/storeLibrary.ts';
import { agentObject, consistentSkill, listedAgent, skillObject, skillRow, workflow, workflowObject } from './library.fixture.ts';

const server = (name: string, origin?: 'user' | 'builtin', factories?: string[]) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServer',
    metadata: { name, creationTimestamp: '2026-11-15T00:00:00Z', resourceVersion: 'v1' },
    spec: { type: 'http', url: `https://${name}.example` },
    status: { ...(origin ? { origin } : {}), ...(factories ? { factories } : {}) },
  }) satisfies McpServer;

const place = {
  apiVersion: 'nemia/v1',
  kind: 'Place',
  metadata: { name: 'git', creationTimestamp: '1970-01-01T00:00:00.000Z', resourceVersion: '1' },
  spec: { description: 'A worktree for each step.' },
  status: { origin: 'builtin', factories: ['forge'] },
} satisfies Place;

test("the library's two groups: the user's items, then every builtin, each kind in its order and each by name, with the factories that use them, a changed builtin and a builtin the user's copy replaces", () => {
  const skill = skillObject(consistentSkill({ skill: skillRow({ name: 'tidy', from: 'user', found: null }) }));
  const builtinTidy = { ...skill, status: { ...skill.status, origin: 'builtin' as const, factories: [] } };
  const { user, builtin } = libraryItemsOf(
    {
      skills: [{ ...skill, status: { ...skill.status, origin: 'user', factories: ['shop'], builtinChanged: true } }],
      agents: [],
      servers: [server('zeta', 'builtin', ['mill']), server('alpha')],
      workflows: [workflowObject(workflow({ name: 'dev', from: 'user' }))],
      places: [place],
    },
    {
      skills: [builtinTidy],
      agents: [agentObject(listedAgent({ name: 'implementer', from: 'builtin' }, ['acme']))],
      workflows: [workflowObject(workflow({ name: 'stats-review', from: 'builtin' }))],
    },
  );
  assert.deepEqual(
    user.map((one) => `${one.kind}.${one.name}`),
    ['Skill.tidy', 'McpServer.alpha', 'Workflow.dev'],
    'a server that says no origin is the user library’s',
  );
  assert.deepEqual(
    builtin.map((one) => [`${one.kind}.${one.name}`, one.origin, [...one.factories], one.shadowed]),
    [
      ['Skill.tidy', 'builtin', [], true],
      ['Agent.implementer', 'builtin', ['acme'], false],
      ['McpServer.zeta', 'builtin', ['mill'], false],
      ['Workflow.stats-review', 'builtin', [], false],
      ['Place.git', 'builtin', ['forge'], false],
    ],
  );
  assert.equal(builtin.at(-1)?.description, 'A worktree for each step.', 'a place says what it is for');
  assert.deepEqual(
    user.map((one) => [one.factories.length, one.builtinChanged]),
    [
      [1, true],
      [0, false],
      [0, false],
    ],
  );
  assert.deepEqual(
    user.map((one) => one.description),
    ['Read a diff.', null, 'An intent to main.'],
    'each says what it is for as its object does; a server says nothing',
  );
});

const item = (kind: LibraryItem['kind'], name: string) =>
  ({
    kind,
    name,
    description: null,
    origin: 'user',
    factories: [],
    builtinChanged: false,
    shadowed: false,
  }) satisfies LibraryItem;

const source = (place: AgentSource['place'], name: string, error: string | null = null) =>
  ({
    place,
    repo: place === 'repository' ? '/code/app' : null,
    dir: '/srv/agents',
    file: `/srv/agents/${name}.md`,
    name,
    description: error === null ? `${name} things` : null,
    version: error === null ? 'v1' : null,
    error,
  }) satisfies AgentSource;

test("a harness's own agents to import: its place alone, each said held where the library has its name, one that does not read with why", () => {
  const offered = importablesOf(
    [
      source('repository', 'theirs'),
      source('library', 'drafter'),
      source('path', 'named'),
      source('harness', 'drafter'),
      source('harness', 'scout'),
      source('harness', 'odd', 'no name'),
    ],
    [item('Agent', 'drafter'), item('Skill', 'scout')],
  );
  assert.deepEqual(
    offered.map((one) => [one.name, one.held, one.error]),
    [
      ['drafter', true, null],
      ['scout', false, null],
      ['odd', false, 'no name'],
    ],
    'a skill of the same name holds no agent',
  );
  assert.equal(offered[1]?.file, '/srv/agents/scout.md', 'imported by its file, as the copy takes it');
});
