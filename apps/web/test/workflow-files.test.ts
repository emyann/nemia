/**
 * What the Files tab decides: the folder's files in the order of use (`workflowFilesTree`, whose laws no solver reaches: they are held here
 * over generated folders), the nodes a view hands it (`nodeUsesOf`), the file the address opens, WORKFLOW.md's rows, and the words of
 * "Signs off with" (`fieldTypeWord`, and the schema readers the contract declares).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { StepOutputServed } from 'objects';
import type { FileRow, FilesAsked, NodeUse } from '../contracts/workflow-files.contract.ts';
import { pageFileKeys } from '../src/lib/fileKeys.ts';
import { fieldDescription, fieldTypeWord, requiredFields } from '../src/lib/schemaFields.ts';
import { signsOffRows } from '../src/lib/signsOff.ts';
import { nodeUsesOf, openedFile, workflowFilesTree } from '../src/lib/workflowFiles.ts';
import { stepSpec, workflow } from './library.fixture.ts';

const PAGE = 'WORKFLOW.md';
const own = (node: NodeUse) => `${node.name}.md`;
const usedBy = (nodes: readonly NodeUse[], file: string) => nodes.some((node) => own(node) === file || node.output === file);
const at = (rows: readonly FileRow[], node: string) => rows.findIndex((row) => row.node === node);

/** A folder drawn from a seed: the same seed, the same folder. */
function folder(seed: number) {
  let state = seed;
  const next = (n: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  const names = ['a', 'b', 'c', 'd'].slice(0, next(4) + 1);
  const schemas = ['x.schema.json', 'y.schema.json'];
  const extras = ['README.md', 'notes.md', 'z.json'].filter(() => next(2) === 0);
  const nodes = names.map((name) => {
    const agent = next(3);
    return {
      name,
      kind: 'step' as const,
      output: next(2) === 0 ? (schemas[next(2)] ?? null) : null,
      agent:
        agent === 0
          ? null
          : {
              name: `ag${agent}`,
              key: agent === 1 ? ('hired' as const) : ('agent' as const),
              file: `ag${agent}.md`,
              output: next(2) === 0 ? `ag${agent}.schema.json` : null,
            },
    };
  });
  const files = [...(next(4) === 0 ? [] : [PAGE]), ...nodes.map(own), ...schemas, ...extras].filter(
    (file, i, all) => all.indexOf(file) === i,
  );
  return { files, nodes } satisfies FilesAsked;
}

describe('workflowFilesTree', () => {
  test('keeps its laws over generated folders', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const { files, nodes } = folder(seed);
      const rows = workflowFilesTree({ files, nodes });
      const say = `seed ${seed}`;
      assert.equal(new Set(rows.map((row) => row.id)).size, rows.length, `${say}: ids are unique`);
      if (files.includes(PAGE)) assert.deepEqual(rows.at(0), { id: PAGE, file: PAGE, agent: null, depth: 0, node: null, word: null }, say);
      nodes.forEach((node, i) => {
        const mine = rows.filter((row) => row.node === node.name);
        assert.equal(mine.length, 1, `${say}: one row for ${node.name}`);
        assert.deepEqual([mine[0]?.file, mine[0]?.depth, mine[0]?.word, mine[0]?.agent], [own(node), 0, node.kind, null], say);
        if (i > 0) assert.ok(at(rows, nodes[i - 1]?.name ?? '') < at(rows, node.name), `${say}: the workflow's order`);
        const start = at(rows, node.name);
        const end = rows.slice(start + 1).findIndex((row) => row.depth === 0);
        const below = end === -1 ? rows.slice(start + 1) : rows.slice(start + 1, start + 1 + end);
        if (node.output !== null && files.includes(node.output))
          assert.ok(
            below.some((row) => row.file === node.output && row.agent === null && row.depth === 1 && row.word === 'output'),
            say,
          );
        if (node.agent !== null) {
          const agent = node.agent;
          const place = below.findIndex(
            (row) => row.file === agent.file && row.agent === agent.name && row.depth === 1 && row.word === agent.key,
          );
          assert.notEqual(place, -1, `${say}: the agent is under its node`);
          if (agent.output !== null) {
            const schema = below.at(place + 1);
            assert.deepEqual([schema?.file, schema?.agent, schema?.depth, schema?.word], [agent.output, agent.name, 2, 'output'], say);
          }
        }
      });
      for (const file of files) {
        if (file === PAGE || usedBy(nodes, file)) continue;
        const place = rows.findIndex(
          (row) => row.file === file && row.depth === 0 && row.node === null && row.word === null && row.agent === null,
        );
        assert.ok(place > Math.max(...nodes.map((node) => at(rows, node.name))), `${say}: ${file} is at the foot`);
      }
      for (const row of rows) {
        if (row.agent === null) assert.ok(files.includes(row.file), `${say}: ${row.file} is a file of the folder`);
        if (row.agent === null && row.depth === 0 && row.node === null) assert.ok(row.file === PAGE || !usedBy(nodes, row.file), say);
      }
    }
  });

  test('lists a file two nodes use under each, as two rows', () => {
    const shared = 'x.schema.json';
    const rows = workflowFilesTree({
      files: [PAGE, 'a.md', 'b.md', shared],
      nodes: [
        { name: 'a', kind: 'step', output: shared, agent: null },
        { name: 'b', kind: 'step', output: shared, agent: null },
      ],
    });
    assert.deepEqual(
      rows.filter((row) => row.file === shared).map((row) => row.id),
      ['a.md>x.schema.json', 'b.md>x.schema.json'],
    );
  });
});

describe('openedFile', () => {
  const rows = workflowFilesTree({
    files: [PAGE, 'a.md', 'x.json'],
    nodes: [{ name: 'a', kind: 'step', output: null, agent: { name: 'ag', key: 'hired', file: 'ag.md', output: null } }],
  });

  test('opens the row the address names, and marks its node', () => {
    assert.deepEqual(openedFile(rows, { file: 'a.md' }), { id: 'a.md', node: 'a' });
    assert.deepEqual(openedFile(rows, { file: 'ag.md', agent: 'ag' }), { id: 'a.md>ag.md', node: null });
  });

  test('opens the first row where the address names none or one the folder lacks', () => {
    assert.equal(openedFile(rows, {}).id, PAGE);
    assert.equal(openedFile(rows, { file: 'gone.md' }).id, PAGE);
    assert.equal(openedFile(rows, { file: 'a.md', agent: 'ag' }).id, PAGE);
  });
});

describe('nodeUsesOf', () => {
  const output = (agentFile: string | null) =>
    ({
      file: 'a.schema.json',
      schema: {},
      owners: {
        ...(agentFile === null ? {} : { notes: { by: 'agent' as const, name: 'ag', file: agentFile } }),
        done: { by: 'step' as const, name: 'a', file: 'a.schema.json' },
      },
    }) satisfies StepOutputServed;
  const view = (hired: string | null, agentKey: string | undefined, agentFile: string | null) =>
    workflow({
      sources: [
        { path: 'WORKFLOW.md', text: '' },
        { path: 'a.md', text: '' },
      ],
      fileTexts: [{ path: 'a.schema.json', text: '{}' }],
      steps: [{ name: 'a', spec: stepSpec(), body: '', own: null, hired, layers: null, mcp: [], output: output(agentFile) }],
      graph: { roots: ['a'], edges: [], nodes: [{ name: 'a', kind: 'step' }] },
      nodes: [{ name: 'a', keys: { output: 'a.schema.json', ...(agentKey === undefined ? {} : { agent: agentKey }) } }],
    });

  test('a hired agent is pointed to by hired, with the schema the owners name', () => {
    const [node] = nodeUsesOf(view('ag', undefined, 'ag.schema.json')).nodes;
    assert.deepEqual(node?.agent, { name: 'ag', key: 'hired', file: 'ag.md', output: 'ag.schema.json' });
    assert.equal(node?.output, 'a.schema.json');
  });

  test('an agent the file names is pointed to by agent, and none gives no agent', () => {
    assert.equal(nodeUsesOf(view(null, 'ag', null)).nodes[0]?.agent?.key, 'agent');
    assert.equal(nodeUsesOf(view(null, 'ag', null)).nodes[0]?.agent?.output, null);
    assert.equal(nodeUsesOf(view(null, undefined, null)).nodes[0]?.agent, null);
  });

  test('lists the markdown and the other files of the folder', () => {
    assert.deepEqual(nodeUsesOf(view(null, undefined, null)).files, ['WORKFLOW.md', 'a.md', 'a.schema.json']);
  });
});

describe('pageFileKeys', () => {
  test('a row only for what the page sets', () => {
    assert.deepEqual(pageFileKeys({ description: null, needs: [], takes: [], handsBack: [] }), []);
    const rows = pageFileKeys({ description: 'Does it.', needs: [{ name: 'git', message: 'x' }], takes: [], handsBack: ['pr'] });
    assert.deepEqual(
      rows.map((row) => row.key),
      ['description', 'needs', 'handsBack'],
    );
  });
});

describe('Signs off with', () => {
  const schema = {
    type: 'object',
    required: ['kind'],
    properties: {
      kind: { type: 'string', enum: ['a', 'b'], description: 'Which.' },
      names: { type: 'array', items: { type: 'string' } },
      cards: { type: 'array', items: { type: 'object', properties: { title: {}, body: {} } } },
      asked: { type: 'array' },
      plain: { type: 'boolean' },
      loose: {},
    },
  };

  test('says each field by its type', () => {
    const word = (field: string, shapes?: Record<string, string>) => fieldTypeWord(schema, field, shapes);
    assert.equal(word('kind'), 'a, b');
    assert.equal(word('names'), 'list of string');
    assert.equal(word('cards'), 'list of title, body');
    assert.equal(word('asked'), 'list of any');
    assert.equal(word('plain'), 'boolean');
    assert.equal(word('loose'), 'any');
    assert.equal(word('missing'), 'any');
    assert.equal(word('plain', { plain: 'questions' }), 'questions');
  });

  test('reads what is required and described', () => {
    assert.deepEqual(requiredFields(schema), ['kind']);
    assert.deepEqual(requiredFields({}), []);
    assert.equal(fieldDescription(schema, 'kind'), 'Which.');
    assert.equal(fieldDescription(schema, 'plain'), null);
  });

  test('a row each in the order served, a rule between the declarers', () => {
    const rows = signsOffRows({
      file: 's.json',
      schema,
      owners: {
        kind: { by: 'agent', name: 'ag', file: 'ag.schema.json' },
        names: { by: 'agent', name: 'ag', file: 'ag.schema.json' },
        plain: { by: 'step', name: 'a', file: 'a.schema.json' },
      },
    });
    assert.deepEqual(
      rows.map((row) => [row.field, row.ruled, row.required]),
      [
        ['kind', false, true],
        ['names', false, false],
        ['plain', true, false],
      ],
    );
  });
});
