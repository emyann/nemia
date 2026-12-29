/**
 * A page of agents, skills, factories or MCP servers as a table (kind-table.ts): per kind, its columns by priority, a row's cells for a
 * planted object — a definition that does not read, one shadowed; the default factory, one with an error, one with a place untrusted; a
 * server never read — every cell one line, each row's object the item's metadata alone, and the page's `continue` carried. Cells are
 * asserted as the values an object gives them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Agent, Factory, McpServer, Proposal, Skill, SkillUse, Table } from 'objects';
import { skillUseTable } from './wiring-table.ts';
import {
  AGENT_COLUMNS,
  FACTORY_COLUMNS,
  MCP_SERVER_COLUMNS,
  PROPOSAL_COLUMNS,
  SKILL_COLUMNS,
  TITLE_CELL_MOST,
  agentTable,
  factoryTable,
  mcpServerTable,
  proposalTable,
  skillTable,
} from './kind-table.ts';

const meta = (name: string) => ({ name, namespace: 'default', creationTimestamp: '2026-11-01T00:00:00Z', resourceVersion: '1' });

const proposalOf = (name: string, more: { spec?: Partial<Proposal['spec']>; status?: Partial<Proposal['status']> } = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: meta(name),
    spec: { objects: [], title: 'Hire a reviewer', ...more.spec },
    status: { phase: 'waiting', proposedBy: {}, changes: [], widens: false, ...more.status },
  }) satisfies Proposal;

const page = <K extends string, I>(kind: K, items: readonly I[], cont?: string) => ({
  apiVersion: 'nemia/v1' as const,
  kind,
  metadata: cont === undefined ? {} : { continue: cont },
  items,
});

const agentOf = (name: string, more: { spec?: Partial<Agent['spec']>; status?: Partial<Agent['status']> } = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Agent',
    metadata: meta(name),
    spec: { description: `Does ${name}.`, instructions: 'Long instructions\nthat a table leaves out.', ...more.spec },
    status: {
      origin: 'repo',
      dir: '/d',
      file: '/d/a.md',
      source: '---\nname: a\n---\nthe whole file',
      usedBy: [],
      fills: [],
      factories: [],
      given: [],
      copied: null,
      untried: null,
      card: null,
      cardError: null,
      error: null,
      ...more.status,
    },
  }) satisfies Agent;

const skillOf = (name: string, more: { spec?: Partial<Skill['spec']>; status?: Partial<Skill['status']> } = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Skill',
    metadata: meta(name),
    spec: { body: 'The whole body\nof the skill.', ...more.spec },
    status: {
      origin: 'user',
      dir: '/s',
      source: '',
      entry: null,
      error: null,
      preload: false,
      cost: null,
      usedBy: [],
      found: null,
      copyHint: null,
      heldIn: 'library',
      volume: null,
      ...more.status,
    },
  }) satisfies Skill;

const factoryOf = (name: string, more: { spec?: Partial<Factory['spec']>; status?: Partial<Factory['status']> } = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Factory',
    metadata: meta(name),
    spec: { hires: {}, volumes: [], ...more.spec },
    status: { conditions: [], untrusted: [], ...more.status },
  }) satisfies Factory;

const serverOf = (name: string, spec: Partial<McpServer['spec']> = {}, status?: McpServer['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServer',
    metadata: meta(name),
    spec: { type: 'http', url: `https://${name}.example/mcp`, ...spec },
    ...(status === undefined ? {} : { status }),
  }) satisfies McpServer;

/** The cells of `table`'s row `at`, by column name. */
const cellsOf = (table: Table, at: number) => {
  const row = table.rows[at];
  assert.ok(row, `the table has a row ${at}`);
  return Object.fromEntries(table.columnDefinitions.map((c, i) => [c.name, row.cells[i]])) satisfies Record<string, unknown>;
};

/** Every cell of `table` is a string of one line. */
const oneLineEach = (table: Table) => {
  for (const row of table.rows) {
    assert.equal(row.cells.length, table.columnDefinitions.length);
    for (const cell of row.cells) {
      assert.equal(typeof cell, 'string');
      assert.ok(!String(cell).includes('\n'), `a cell is one line: ${JSON.stringify(cell)}`);
    }
  }
};

const shown = (columns: Table['columnDefinitions']) => columns.filter((c) => c.priority === 0).map((c) => c.name);

test('each kind shows by default the columns a person scans, the rest wide', () => {
  assert.deepEqual(shown(AGENT_COLUMNS), ['Name', 'Origin', 'Description', 'Note', 'Factories']);
  assert.deepEqual(shown(SKILL_COLUMNS), ['Name', 'Origin', 'Held in', 'Description', 'Note', 'Factories']);
  assert.deepEqual(shown(FACTORY_COLUMNS), ['Name', 'Repositories', 'Note']);
  assert.deepEqual(shown(MCP_SERVER_COLUMNS), ['Name', 'Origin', 'Type', 'Runs', 'State', 'Tools', 'Error', 'Factories']);
  assert.deepEqual(shown(PROPOSAL_COLUMNS), ['Name', 'Phase', 'Widens', 'Title']);
  for (const columns of [AGENT_COLUMNS, SKILL_COLUMNS, FACTORY_COLUMNS, MCP_SERVER_COLUMNS, PROPOSAL_COLUMNS])
    assert.ok(columns.every((c) => c.priority === 0 || c.priority === 1));
});

test("an agent's row: its words, why it does not read, what shadows it, its card, its users and its copy", () => {
  const table = agentTable(
    page('AgentList', [
      agentOf('reviewer', {
        spec: { description: 'Reviews a change.\nAt length.', skills: 'git, look', mcp: 'github', harnessPrompt: 'keep' },
        status: {
          card: [{ id: 'review', name: 'Review', description: 'Reviews.', tags: [] }],
          usedBy: [{ from: 'repo', workflow: 'build', step: 'review' }],
          copied: { source: '/t/reviewer.md', version: 'abc', now: 'changed' },
        },
      }),
      agentOf('broken', { status: { error: 'its frontmatter is not YAML\nline 2', shadowedBy: 'user', cardError: 'no output' } }),
    ]),
  );
  oneLineEach(table);
  assert.deepEqual(cellsOf(table, 0), {
    Name: 'reviewer',
    Origin: 'repo',
    Description: 'Reviews a change.',
    Note: '',
    Factories: '',
    Skills: 'git, look',
    'Can do': 'review',
    MCP: 'github',
    'Harness prompt': '',
    'Used by': 'build/review',
    Copied: 'from /t/reviewer.md at abc; the source has changed since',
  });
  const broken = cellsOf(table, 1);
  assert.match(String(broken.Note), /^does not read: its frontmatter is not YAML; shadowed by user$/);
  assert.match(String(broken['Can do']), /no output/);
});

test("a skill's row: its description from its entry where its spec has none, its preload, cost, users and tags", () => {
  const table = skillTable(
    page('SkillList', [
      skillOf('git', {
        spec: { tags: ['vcs', 'git'] },
        status: {
          entry: { id: 'git', name: 'git', description: 'Keep work in git.', tags: [] },
          preload: true,
          cost: { preload: true, listed: 10, body: 900, perTurn: 910 },
          usedBy: [{ from: 'repo', name: 'implementer' }],
          shadowedBy: 'factory',
          heldIn: 'repository',
          volume: 'acme',
        },
      }),
    ]),
  );
  oneLineEach(table);
  assert.deepEqual(cellsOf(table, 0), {
    Name: 'git',
    Origin: 'user',
    'Held in': 'repository acme',
    Description: 'Keep work in git.',
    Note: 'shadowed by factory',
    Factories: '',
    Preload: 'preload',
    Cost: '910 tokens a turn',
    'Used by': 'repo/implementer',
    Tags: 'vcs, git',
  });
});

test("a factory's row: the default's sentence, one that does not read, one with a place untrusted and a condition amiss", () => {
  const table = factoryTable(
    page('FactoryList', [
      factoryOf('default'),
      factoryOf('broken', { status: { error: 'factory.yaml does not parse\nat line 3' } }),
      factoryOf('acme', {
        spec: {
          volumes: [
            { name: 'one', path: '/r/one', readOnly: false },
            { name: 'two', path: '/r/two', readOnly: false },
            { name: 'cache', path: '/v', readOnly: true },
          ],
          workflows: ['quick', 'build'],
          hires: { review: 'reviewer', implement: 'implementer' },
          template: { source: 'starter', version: '1.2.0' },
          revisions: 'follow',
          costLines: { build: 80 },
        },
        status: {
          applied: '1.2.0',
          untrusted: [{ place: '/r/one', harness: 'Claude Code', withheld: 'its settings' }],
          conditions: [
            { type: 'Applied', status: 'True', reason: 'Rendered', message: 'fine' },
            { type: 'ConflictsPending', status: 'True', reason: 'Conflicts', message: 'two files conflict' },
          ],
        },
      }),
    ]),
  );
  oneLineEach(table);
  assert.match(String(cellsOf(table, 0).Note), /names no factory/);
  assert.equal(cellsOf(table, 0).Workflows, 'all');
  assert.equal(cellsOf(table, 1).Note, 'factory.yaml does not parse');
  const acme = cellsOf(table, 2);
  assert.equal(acme.Repositories, '/r/one, /r/two');
  assert.match(String(acme.Note), /Claude Code: \/r\/one/);
  assert.match(String(acme.Note), /ConflictsPending True/);
  assert.doesNotMatch(String(acme.Note), /Applied True/);
  assert.equal(acme.Workflows, 'build, quick');
  assert.equal(acme.Hires, 'implement ← implementer, review ← reviewer');
  assert.match(String(acme.Template), /^starter 1\.2\.0, applied at 1\.2\.0$/);
  assert.equal(acme['Cost lines'], 'build $80.00');
  assert.match(String(acme.Volumes), /\/v/);
});

test("an MCP server's row: unread where never read, its tools counted, its headers named and never their values", () => {
  const table = mcpServerTable(
    page('McpServerList', [
      serverOf('docs', { headers: { 'X-Key': 'secret-value', Authorization: 'Bearer t' } }),
      serverOf('tracker', {}, { state: 'connected', tools: 4 }),
    ]),
  );
  oneLineEach(table);
  assert.deepEqual(cellsOf(table, 0), {
    Name: 'docs',
    Origin: '',
    Type: 'http',
    Runs: 'https://docs.example/mcp',
    State: 'unread',
    Tools: '',
    Error: '',
    Factories: '',
    Headers: 'Authorization, X-Key',
  });
  assert.ok(!JSON.stringify(table.rows).includes('secret-value'));
  assert.equal(cellsOf(table, 1).State, 'connected');
  assert.equal(cellsOf(table, 1).Tools, '4');
});

test('a library list names the factories that use each item, and a library server its origin; a namespace list leaves both empty', () => {
  const table = mcpServerTable(page('McpServerList', [serverOf('docs', {}, { origin: 'builtin', factories: ['acme', 'beta'] })]));
  assert.equal(cellsOf(table, 0).Origin, 'builtin');
  assert.equal(cellsOf(table, 0).Factories, 'acme, beta');
  const skills = skillTable(page('SkillList', [skillOf('git', { status: { factories: ['acme'] } }), skillOf('look')]));
  assert.equal(cellsOf(skills, 0).Factories, 'acme');
  assert.equal(cellsOf(skills, 1).Factories, '');
  const agents = agentTable(page('AgentList', [agentOf('reviewer', { status: { factories: ['acme', 'beta'] } })]));
  assert.equal(cellsOf(agents, 0).Factories, 'acme, beta');
});

test("each row's object is the item's metadata alone, and the page's continue is carried where it has one", () => {
  const agent = agentOf('a');
  const tables = [
    agentTable(page('AgentList', [agent], 'next')),
    skillTable(page('SkillList', [skillOf('a')], 'next')),
    factoryTable(page('FactoryList', [factoryOf('a')], 'next')),
    mcpServerTable(page('McpServerList', [serverOf('a')], 'next')),
  ];
  for (const table of tables) {
    assert.equal(table.kind, 'Table');
    assert.deepEqual(table.metadata, { continue: 'next' });
    assert.deepEqual(table.rows[0]?.object, { kind: 'PartialObjectMetadata', apiVersion: 'meta.k8s.io/v1', metadata: meta('a') });
  }
  assert.deepEqual(agentTable(page('AgentList', [agent])).metadata, {});
});

test("a proposal's row: its phase, whether it widens, its title, who proposed it and how many changes", () => {
  const table = proposalTable(
    page('ProposalList', [
      proposalOf('p1', {
        spec: { title: 'Hire a reviewer.' },
        status: {
          phase: 'applied',
          widens: true,
          proposedBy: { agent: 'implementer', run: 'r1', step: 'plan' },
          changes: [
            { resource: 'agents', name: 'a', verb: 'create', access: 'widens' },
            { resource: 'workflows', name: 'w', verb: 'update', access: 'same' },
          ],
        },
      }),
      proposalOf('p2'),
    ]),
  );
  assert.deepEqual(cellsOf(table, 0), {
    Name: 'p1',
    Phase: 'applied',
    Widens: true,
    Title: 'Hire a reviewer.',
    'Proposed by': 'implementer (r1/plan)',
    Changes: 2,
  });
  assert.deepEqual(cellsOf(table, 1), {
    Name: 'p2',
    Phase: 'waiting',
    Widens: false,
    Title: 'Hire a reviewer',
    'Proposed by': 'owner',
    Changes: 0,
  });
});

test("a proposal's row carries none of its objects, however large, and a long title is cut", () => {
  const large = { body: 'x'.repeat(1_000_000) };
  const object = { kind: 'Agent' as const, metadata: { name: 'a', resourceVersion: '1' }, spec: large };
  const table = proposalTable(
    page('ProposalList', [
      proposalOf('big', {
        spec: { objects: [object], title: 'y'.repeat(TITLE_CELL_MOST + 50) },
        status: { phase: 'applied', before: [object] },
      }),
    ]),
  );
  assert.ok(JSON.stringify(table.rows).length < TITLE_CELL_MOST + 1_000);
  assert.deepEqual(table.rows[0]?.object, { kind: 'PartialObjectMetadata', apiVersion: 'meta.k8s.io/v1', metadata: meta('big') });
  const title = String(cellsOf(table, 0).Title);
  assert.equal(title.length, TITLE_CELL_MOST);
  assert.ok(title.endsWith('…'));
});

test('a skill list as a table: who gets each skill, where it is stored, who names it, and the fix of a missing one', () => {
  const use = (name: string, status: Partial<SkillUse['status']>) =>
    ({
      apiVersion: 'nemia/v1',
      kind: 'SkillUse',
      metadata: meta(name),
      spec: { gets: 'named' },
      status: {
        state: 'listed',
        storedIn: 'library',
        volume: null,
        folder: null,
        gets: 'named',
        chosen: true,
        workflowOnly: false,
        homeOff: false,
        namedBy: [],
        ...status,
      },
    }) satisfies SkillUse;
  const table = skillUseTable(
    page('SkillUseList', [
      use('grilling', { namedBy: [{ by: 'agent', name: 'implementer' }] }),
      use('gone', { state: 'missing', storedIn: null, message: 'gone is no longer found.\nPut it back.' }),
    ]),
  );
  oneLineEach(table);
  assert.deepEqual(cellsOf(table, 0), {
    Name: 'grilling',
    Gets: 'named',
    'Stored in': 'library',
    State: 'listed',
    'Named by': 'agent/implementer',
    Message: '',
  });
  assert.equal(cellsOf(table, 1).State, 'missing');
  assert.equal(cellsOf(table, 1)['Stored in'], '');
});

test("a local server's row: its package at its version, where its install stands, and why it failed", () => {
  const local = (status: McpServer['status']) => ({
    ...serverOf('files', {}, status),
    spec: { type: 'stdio' as const, package: { registryType: 'npm' as const, identifier: 'some-server', version: '1.2.3' } },
  });
  const table = mcpServerTable(
    page('McpServerList', [
      local({ install: { phase: 'failed', message: 'npm error 404\nnot found' } }),
      local({ install: { phase: 'installed' } }),
      local({ origin: 'user' }),
    ]),
  );
  const shownOf = (at: number) => {
    const { Type, Runs, State, Error } = cellsOf(table, at);
    return [Type, Runs, State, Error];
  };
  assert.deepEqual(shownOf(0), ['stdio', 'some-server@1.2.3', 'failed', 'npm error 404']);
  assert.deepEqual(shownOf(1), ['stdio', 'some-server@1.2.3', 'installed', '']);
  assert.deepEqual(shownOf(2), ['stdio', 'some-server@1.2.3', 'unread', '']);
});
