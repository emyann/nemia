/** `workflowSpecOf`: a workflow folder's text files read as the spec a Workflow carries. */
import { afterAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { workflowSpecOf } from './workflow-spec.ts';
import { Schema } from 'effect';
import { NodeKeys } from 'objects';
import { parseWorkflow, renderStep } from '../workflow/index.ts';
import { readKeys } from '../former/former.ts';
import { frontmatterValues, MAP_KEYS } from '../frontmatter/frontmatter.ts';
import { splitFrontmatter } from '../step/step.ts';

test("a folder's files as a spec: its steps by name, its page's parts, and its other text files sorted, none of them markdown", () => {
  const spec = workflowSpecOf([
    { name: 'route.schema.json', text: '{}' },
    { name: 'b.md', text: '---\nkind: step\nagent: x\n---\nDo b.\n' },
    {
      name: 'WORKFLOW.md',
      text: '---\ndescription: Plan and ship.\nneeds:\n  - {name: shell, message: a shell, check: "true"}\n---\n# dev\n',
    },
    { name: 'README.md', text: '# Notes\n' },
    { name: 'check.ts', text: 'export {};\n' },
    { name: 'a.md', text: 'Do a.\n' },
  ]);
  assert.equal(spec.description, 'Plan and ship.');
  assert.deepEqual(spec.needs, [{ name: 'shell', message: 'a shell', check: 'true' }]);
  assert.equal(spec.body, '# dev\n');
  assert.equal('readme' in spec, false);
  assert.deepEqual(
    spec.nodes.map((s) => [s.name, s.keys]),
    [
      ['a', {}],
      ['b', { kind: 'step', agent: 'x' }],
    ],
  );
  assert.deepEqual(
    (spec.files ?? []).map((f) => f.path),
    ['check.ts', 'route.schema.json'],
  );
  assert.equal('description' in workflowSpecOf([{ name: 'a.md', text: '' }]), false, 'a folder with no page says none');
});

test("a step's keys in the form the spec carries them: a list a file writes `a, b` as its names", () => {
  const [step] = workflowSpecOf([{ name: 'b.md', text: '---\nkind: step\nafter: a, c\nagent: x\n---\nDo b.\n' }]).nodes;
  assert.deepEqual(step?.keys, { kind: 'step', after: ['a', 'c'], agent: 'x' });
});

test("a step's skills, which a file writes as 'a, b', are carried as its names", () => {
  const [step] = workflowSpecOf([{ name: 'b.md', text: '---\nskills: a, b\n---\nDo b.\n' }]).nodes;
  assert.deepEqual(step?.keys, { skills: ['a', 'b'] });
});

test('markdown in capitals is markdown: a WORKFLOW.MD is the page, and no .MD is among the other files', () => {
  const spec = workflowSpecOf([
    { name: 'WORKFLOW.MD', text: '---\ndescription: Flow.\n---\n# Flow\n' },
    { name: 'NOTES.MD', text: 'notes\n' },
    { name: 'a.md', text: 'Do a.\n' },
  ]);
  assert.equal(spec.body, '# Flow\n');
  assert.equal(spec.nodes.length, 1, 'and no step is the page');
  assert.equal(spec.files, undefined, 'no file but markdown, so no files are said');
});

describe("a key the loader reads as text though it holds a map is carried as readKeys' JSON text, flow or block, and written back loads as it was", () => {
  let routed!: { name: string; keys: Record<string, unknown>; body: string };
  let routedBack!: string;
  const policy = { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [78] } }] };
  const rows: [string, string][] = [
    ['a flow map', 'checkFailurePolicy: { rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }\n'],
    [
      'a block map',
      'checkFailurePolicy:\n  rules:\n    - action: FailStep\n      onExitCodes:\n        operator: In\n        values: [78]\n',
    ],
  ];
  for (const [form, lines] of rows)
    test(form, () => {
      const text = `---\nkind: step\nplace: git\ncheck: npm test\nretries: 2\n${lines}---\nDo it.\n`;
      const [step] = workflowSpecOf([{ name: 'implement.md', text }]).nodes;
      const read = readKeys('implement', splitFrontmatter('implement', text).block ?? '', () => undefined, MAP_KEYS).meta;
      assert.equal(step?.keys.checkFailurePolicy, read.checkFailurePolicy, "readKeys' text");
      assert.ok(Schema.is(NodeKeys)(step?.keys), "objects' NodeKeys, as it stands");
      const written = renderStep({ name: 'implement', body: step?.body ?? '', ...step?.keys } as never);
      assert.deepEqual(parseWorkflow('implement', written).checkFailurePolicy, policy);
    });
  afterAll(() => {
    [routed] = workflowSpecOf([{ name: 'gate.md', text: '---\nkind: condition\nroute:\n  script: route.ts\n---\nRoute.\n' }]).nodes;
    assert.equal(routed?.keys.route, JSON.stringify({ script: 'route.ts' }), '`route:` as a map is text too');
    routedBack = renderStep({ name: 'gate', body: routed?.body ?? '', ...routed?.keys, routes: '{ a: end, b: end }' } as never);
    assert.match(routedBack, /^route:\n {2}script: route\.ts$/m, 'and written back, a map again');
  });
});

describe('a gate that names a role and files is carried as the map its file writes, flow or block, and written back is that map', () => {
  const gate = { role: 'signer', files: { paths: ['docs/**', '${{ settings.signed }}'], changes: 'modified ${{ settings.more }}' } };
  const rows: [string, string][] = [
    ['a flow map', `gate: ${JSON.stringify(gate)}\n`],
    [
      'a block map',
      'gate:\n  role: signer\n  files:\n    paths:\n      - docs/**\n      - ${{ settings.signed }}\n    changes: modified ${{ settings.more }}\n',
    ],
  ];
  for (const [form, lines] of rows)
    test(form, () => {
      const [step] = workflowSpecOf([{ name: 'sign.md', text: `---\nkind: step\nplace: git\n${lines}---\nSign it.\n` }]).nodes;
      assert.deepEqual(step?.keys.gate, gate);
      assert.ok(Schema.is(NodeKeys)(step?.keys), "objects' NodeKeys, as it stands");
      const written = renderStep({ name: 'sign', body: step?.body ?? '', ...step?.keys } as never);
      assert.deepEqual(workflowSpecOf([{ name: 'sign.md', text: written }]).nodes[0]?.keys.gate, gate);
    });
  test("REFUSED by the schema: a list's word that is no change and holds no expression", () => {
    assert.equal(Schema.is(NodeKeys)({ gate: { files: { paths: 'docs/**', changes: ['renamed'] } } }), false);
  });
});

describe("a step's named checks, a list of maps, are carried as readKeys' JSON text, flow or block, and written back run the same checks", () => {
  const rows: [string, string][] = [
    ['a flow list', 'checks: [ { name: test, run: npm test }, { name: lint, run: npm run lint, after: [test] } ]\n'],
    ['a block list', 'checks:\n  - name: test\n    run: npm test\n  - name: lint\n    run: npm run lint\n    after: [test]\n'],
  ];
  for (const [form, lines] of rows)
    test(form, () => {
      const text = `---\nkind: step\nplace: git\nretries: 2\n${lines}---\nDo it.\n`;
      const [step] = workflowSpecOf([{ name: 'implement.md', text }]).nodes;
      const read = readKeys('implement', splitFrontmatter('implement', text).block ?? '', () => undefined, MAP_KEYS).meta;
      assert.equal(typeof step?.keys.checks, 'string', 'text, as a step key takes it');
      assert.equal(step?.keys.checks, read.checks, "readKeys' text");
      assert.ok(Schema.is(NodeKeys)(step?.keys), "objects' NodeKeys, as it stands");
      const written = renderStep({ name: 'implement', body: step?.body ?? '', ...step?.keys } as never);
      assert.deepEqual(parseWorkflow('implement', written).checks, parseWorkflow('implement', text).checks);
    });
});

test("a harness's block is read into its fence keys as the parser reads it, written back as the block, and a key no step has stays to be refused", () => {
  const text = '---\nkind: step\nplace: git\nclaude:\n  fence:\n    disallowedTools: Bash(*:4318*), Bash(*:4317*)\n---\nDo it.\n';
  const [step] = workflowSpecOf([{ name: 'design.md', text }]).nodes;
  assert.deepEqual(step?.keys, { kind: 'step', place: 'git', disallowedTools: ['Bash(*:4318*)', 'Bash(*:4317*)'] });
  assert.ok(Schema.is(NodeKeys)(step?.keys), "objects' NodeKeys, as it stands");
  const written = renderStep({ name: 'design', body: step?.body ?? '', ...step?.keys } as never);
  assert.match(written, /^claude:\n {2}fence:\n {4}disallowedTools: /m, 'written back under its block');
  assert.deepEqual(parseWorkflow('design', written).disallowedTools, parseWorkflow('design', text).disallowedTools);
  const [misspelled] = workflowSpecOf([{ name: 'design.md', text: text.replace('claude:', 'claud:') }]).nodes;
  assert.ok(misspelled !== undefined && 'claud' in misspelled.keys, 'a key no step has is carried, for the write to refuse');
  assert.throws(() => renderStep({ name: 'design', body: misspelled.body, ...misspelled.keys } as never));
});

describe('a word of a text key that YAML reads as a boolean, a number or null is that word in the spec, quoted or plain, and a step written keeps it a string', () => {
  for (const word of ['true', 'false', '1', '1.50', 'null', '~'])
    test(word, () => {
      for (const run of [word, JSON.stringify(word)]) {
        const [step] = workflowSpecOf([{ name: 'accept.md', text: `---\nkind: command\nplace: git\nrun: ${run}\n---\n` }]).nodes;
        assert.equal(step?.keys.run, word);
        assert.ok(Schema.is(NodeKeys)(step?.keys), "objects' NodeKeys, as it stands");
        const written = renderStep({ name: 'accept', body: '', ...step?.keys } as never);
        assert.equal((frontmatterValues(splitFrontmatter('accept', written).block ?? '') as { run?: unknown }).run, word);
        assert.equal(parseWorkflow('accept', written).run, word);
      }
    });
  test('a list of names holds words too, a harness block its fence, and a count and a flag stay what they are', () => {
    const text =
      '---\nkind: step\nplace: git\nafter: 1\nskills: [2, true]\nclaude:\n  fence:\n    disallowedTools: 3\nretries: 2\nremote: true\n---\nDo it.\n';
    const [step] = workflowSpecOf([{ name: 'b.md', text }]).nodes;
    assert.deepEqual(step?.keys, {
      kind: 'step',
      place: 'git',
      after: ['1'],
      skills: ['2', 'true'],
      disallowedTools: ['3'],
      retries: 2,
      remote: true,
    });
    const written = renderStep({ name: 'b', body: '', ...step.keys } as never);
    assert.match(written, /^after: "1"$/m);
    assert.match(written, /^retries: 2$/m);
    assert.match(written, /^remote: true$/m);
  });
  const nested: [string, string, unknown][] = [
    ['checks', '[ { name: "true", run: "1", after: [] }, { name: "null", condition: ready, after: ["true"] } ]', undefined],
    ['gate', '{ role: "1", files: { paths: ["2", docs], changes: [modified] } }', undefined],
    ['routes', '{ a: "1", b: ["2", "true"] }', undefined],
    [
      'checkFailurePolicy',
      '{ rules: [ { action: FailStep, onExitCodes: { operator: In, values: [78] } } ] }',
      { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [78] } }] },
    ],
  ];
  for (const [key, line, numbers] of nested)
    test(`inside ${key}, ${numbers === undefined ? 'each word stays a string' : 'an exit code stays a number'}`, () => {
      const [step] = workflowSpecOf([{ name: 'b.md', text: `---\n${key}: ${line}\n---\nDo it.\n` }]).nodes;
      const written = renderStep({ name: 'b', body: '', ...step?.keys } as never);
      const read = (block: string) => (frontmatterValues(block) as Record<string, unknown>)[key];
      assert.deepEqual(read(splitFrontmatter('b', written).block ?? ''), numbers ?? read(`${key}: ${line}\n`));
    });
  test('a key written with no value is unset', () => {
    const [step] = workflowSpecOf([{ name: 'b.md', text: '---\nkind: step\nmodel:\n---\nDo it.\n' }]).nodes;
    assert.equal(step?.keys.model, null);
  });
});
