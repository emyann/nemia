/**
 * A page of workflows, templates or places as a table (definition-table.ts): a row per item with as many cells as columns, each one line,
 * the item's metadata alone beside them, read off what a list serves of each and never a file's content. Cells are asserted as the values a
 * planted object gives them.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { PlaceList, ProgramList, TemplateList, WorkflowList } from 'objects';

type WorkflowListed = WorkflowList['items'][number];
type TemplateListed = TemplateList['items'][number];
import { placeTable, programTable, templateTable, workflowTable } from './definition-table.ts';

const meta = (name: string) => ({ name, namespace: 'default', creationTimestamp: '2026-11-01T00:00:00Z', resourceVersion: '1' });

const page = <K extends string, I>(kind: K, items: readonly I[]) => ({ apiVersion: 'nemia/v1' as const, kind, metadata: {}, items });

const workflowOf = (name: string, status: Partial<WorkflowListed['status']> = {}) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Workflow',
    metadata: meta(name),
    spec: {
      description: 'Builds a card.\nIn three steps.',
      needs: [],
      nodes: [
        { name: 'design', keys: {} },
        { name: 'implement', keys: {} },
      ],
    },
    status: {
      origin: 'repo',
      dir: `/repo/workflows/${name}`,
      graph: { roots: [], nodes: [], edges: [] },
      steps: [],
      schemas: ['design.schema.json'],
      sources: [],
      settings: {},
      folderTeam: false,
      error: null,
      unfilled: null,
      ...status,
    },
  }) satisfies WorkflowListed;

test('a workflow prints its origin, its steps counted, its description cut at its first line, and a note of what stops it', () => {
  const table = workflowTable(
    page('WorkflowList', [
      workflowOf('build'),
      workflowOf('broken', { error: 'no step\nat all', shadowedBy: 'factory', unfilled: 'no agent' }),
    ]),
  );
  assert.deepEqual(
    table.rows.map((row) => row.cells),
    [
      ['build', 'repo', 2, 'Builds a card.', '', '', false, 'design.schema.json'],
      [
        'broken',
        'repo',
        2,
        'Builds a card.',
        'does not read: no step; shadowed by factory; cannot start: no agent',
        '',
        false,
        'design.schema.json',
      ],
    ],
  );
  for (const row of table.rows) {
    assert.equal(row.cells.length, table.columnDefinitions.length);
    assert.equal((row.object as { kind: string }).kind, 'PartialObjectMetadata');
  }
});

test('a place prints its origin, its description cut at its first line, and the factories that use it', () => {
  const place = {
    apiVersion: 'nemia/v1',
    kind: 'Place',
    metadata: { name: 'desk', creationTimestamp: '1970-01-01T00:00:00.000Z', resourceVersion: '1' },
    spec: { description: 'Gives each step a desk.\nOf its own.' },
    status: { origin: 'builtin', factories: ['forge', 'mill'] },
  } satisfies PlaceList['items'][number];
  const table = placeTable(page('PlaceList', [place]));
  assert.deepEqual(
    table.rows.map((row) => row.cells),
    [['desk', 'builtin', 'Gives each step a desk.', 'forge, mill']],
  );
  assert.equal(table.columnDefinitions.length, 4);
});

test('a template prints its version and description, and its first problem with how many more', () => {
  const template = {
    apiVersion: 'nemia/v1',
    kind: 'Template',
    metadata: meta('sdlc'),
    spec: { version: '3.11.0', description: 'The team that builds Nemia.', settings: {}, hires: {} },
    status: {
      source: '/t/sdlc',
      workflows: ['build', 'quick'],
      agents: ['implementer'],
      skills: [],
      programs: [],
      triggers: [],
      access: [],
      mcpServers: [],
      problems: ['a\nb', 'c'],
    },
  } satisfies TemplateListed;
  const table = templateTable(page('TemplateList', [template]));
  assert.deepEqual(table.rows[0]?.cells, [
    'sdlc',
    '3.11.0',
    'The team that builds Nemia.',
    'a (and 1 more)',
    'build, quick',
    'implementer',
    '',
  ]);
  assert.equal(table.rows[0]?.cells.length, table.columnDefinitions.length);
});

test('a program prints what it writes and what it listens to, each empty where it says none', () => {
  const programOf = (name: string, spec: Pick<ProgramList['items'][number]['spec'], 'writes' | 'listens'>) =>
    ({ apiVersion: 'nemia/v1', kind: 'Program', metadata: meta(name), spec: { run: 'node watch.ts', duties: [], ...spec } }) as const;
  const table = programTable(
    page('ProgramList', [
      programOf('writer', { writes: ['ci', 'pushed'] }),
      programOf('teller', {
        writes: [],
        listens: [{ event: 'RunStarted' }, { event: 'StepSignedOff', workflow: 'build', step: 'review' }],
      }),
    ]),
  );
  const at = (name: string) => table.columnDefinitions.findIndex((column) => column.name === name);
  assert.deepEqual(
    table.rows.map((row) => [row.cells[at('Writes')], row.cells[at('Listens')]]),
    [
      ['ci, pushed', ''],
      ['', 'RunStarted; StepSignedOff (build/review)'],
    ],
  );
  for (const row of table.rows) assert.equal(row.cells.length, table.columnDefinitions.length);
});
