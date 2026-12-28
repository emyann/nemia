/**
 * What a list leaves out (`src/listed.ts`): `filesLeftOut` names each path of `LISTED_WITHOUT` an object lacks where it holds the path's
 * parent, so an object a list served is told apart from one a read of one served, and a parent that is null or absent names nothing.
 * And `filesHeld` names those it holds, none for an object a list served. That each kind's list serves its items without those paths,
 * every other key kept, is held by each kind's own test. And every write whose success is an object of a kind admits it without those
 * paths, as it answers `Prefer: return=minimal`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { SchemaAST, type Schema } from 'effect';
import { Api, KINDS, LISTED_WITHOUT, filesHeld, filesLeftOut, type Kind } from 'objects';

const whole = {
  spec: {
    role: 'Architect',
    output: { file: 'a.schema.json', text: '{}' },
    view: { file: 'a.view.json', text: '{}' },
    gateView: { file: 'a.gate-view.json', text: '{}' },
    instructions: 'Design.',
  },
  status: { source: '---\n---\nDesign.\n' },
};

test('an agent a read of one served lacks nothing; one a list served lacks each of its files', () => {
  assert.deepEqual(filesLeftOut(LISTED_WITHOUT.Agent, whole), []);
  const listed = {
    spec: {
      role: 'Architect',
      output: { file: 'a.schema.json' },
      view: { file: 'a.view.json' },
      gateView: { file: 'a.gate-view.json' },
    },
    status: {},
  };
  assert.deepEqual(filesLeftOut(LISTED_WITHOUT.Agent, listed), [
    'spec.instructions',
    'spec.output.text',
    'spec.view.text',
    'spec.gateView.text',
    'status.source',
  ]);
});

test('a parent that is null or absent names nothing beneath it', () => {
  assert.deepEqual(filesLeftOut(['spec.output.text'], { spec: { output: null } }), []);
  assert.deepEqual(filesLeftOut(['spec.output.text'], { spec: {} }), []);
  assert.deepEqual(filesLeftOut(['spec.instructions'], {}), []);
});

test('a path through an array names a key any of its items lacks, and none where every item holds it', () => {
  const paths = ['spec.nodes[].body'];
  assert.deepEqual(
    filesLeftOut(paths, {
      spec: {
        nodes: [
          { name: 'a', body: '' },
          { name: 'b', body: 'x' },
        ],
      },
    }),
    [],
  );
  assert.deepEqual(filesLeftOut(paths, { spec: { nodes: [{ name: 'a', body: '' }, { name: 'b' }] } }), paths);
  assert.deepEqual(filesLeftOut(paths, { spec: { nodes: [] } }), []);
});

test('every kind says what its list leaves out, each path under its spec or its status', () => {
  assert.deepEqual(Object.keys(LISTED_WITHOUT).sort(), [...KINDS].sort());
  for (const paths of Object.values(LISTED_WITHOUT))
    for (const path of paths) assert.ok(path.startsWith('spec.') || path.startsWith('status.'), path);
});

test('an object a list served holds none of its files; one written by hand holds those it has, and a whole one every one', () => {
  const paths = LISTED_WITHOUT.Workflow;
  const listed = { spec: { nodes: [{ name: 'a', keys: {} }], files: [{ path: 'check.ts' }] }, status: { steps: [] } };
  assert.deepEqual(filesHeld(paths, listed), []);
  const byHand = { spec: { nodes: [{ name: 'a', keys: {}, body: 'Do it.' }] } };
  assert.deepEqual(filesHeld(paths, byHand), ['spec.nodes[].body']);
  assert.deepEqual(filesHeld(LISTED_WITHOUT.Agent, whole), LISTED_WITHOUT.Agent);
});

/** Whether a value of `ast` may lack the path `segments`: its last key optional, or a parent that holds nothing beneath it. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const admitsWithout = (ast: SchemaAST.AST, segments: readonly string[]): boolean => {
  if (SchemaAST.isSuspend(ast)) return admitsWithout(ast.thunk(), segments);
  if (SchemaAST.isUnion(ast)) return ast.types.every((member) => admitsWithout(member, segments));
  const [segment, ...rest] = segments;
  if (segment === undefined || !SchemaAST.isObjects(ast)) return true;
  const many = segment.endsWith('[]');
  const field = ast.propertySignatures.find((p) => p.name === (many ? segment.slice(0, -2) : segment));
  if (field === undefined) return true;
  if (rest.length === 0) return SchemaAST.isOptional(field.type);
  return many ? itemsAdmitWithout(field.type, rest) : admitsWithout(field.type, rest);
};

/** Whether every item of an array `ast` may lack the path `segments`; true where it is no array. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const itemsAdmitWithout = (ast: SchemaAST.AST, segments: readonly string[]): boolean => {
  if (SchemaAST.isSuspend(ast)) return itemsAdmitWithout(ast.thunk(), segments);
  if (SchemaAST.isUnion(ast)) return ast.types.every((member) => itemsAdmitWithout(member, segments));
  if (!SchemaAST.isArrays(ast)) return true;
  return [...ast.elements, ...ast.rest].every((item) => admitsWithout(item, segments));
};

/** The kind a success Schema is the object of, by its identifier; none for a Schema of no kind. */
const kindOf = (schema: Schema.Top) => {
  const identifier = SchemaAST.resolveIdentifier(schema.ast);
  return (KINDS as readonly string[]).includes(identifier ?? '') ? (identifier as Kind) : undefined;
};

test('every write whose success is an object of a kind admits it without the paths its list leaves out', () => {
  const groups = Api.groups as Readonly<
    Record<string, { readonly endpoints: Readonly<Record<string, { readonly method: string; readonly success: ReadonlySet<Schema.Top> }>> }>
  >;
  const checked: string[] = [];
  for (const [group, { endpoints }] of Object.entries(groups))
    for (const [name, { method, success }] of Object.entries(endpoints)) {
      if (method === 'GET') continue;
      const successes = [...success];
      for (const kind of new Set(successes.map(kindOf))) {
        if (kind === undefined || LISTED_WITHOUT[kind].length === 0) continue;
        checked.push(`${group}.${name}`);
        const admitting = successes.some((schema) => LISTED_WITHOUT[kind].every((path) => admitsWithout(schema.ast, path.split('.'))));
        assert.ok(
          admitting,
          `${group}.${name} answers a ${kind}, which no success of it admits without ${LISTED_WITHOUT[kind].join(', ')}`,
        );
      }
    }
  assert.ok(
    checked.includes('cards.create') && checked.includes('workflows.replace') && checked.includes('proposals.approve'),
    'each kind with text is checked',
  );
  const [workflow] = [...groups.workflows.endpoints.get.success];
  assert.ok(workflow, 'the workflow read answers a Workflow');
  assert.equal(
    admitsWithout(workflow.ast, ['spec', 'nodes[]', 'body']),
    false,
    "a whole Workflow, which a read answers, holds its steps' notes",
  );
});
