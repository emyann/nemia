/**
 * A factory on sdlc 22.1 whose review steps sign off with an output of the factory's own, upgraded onto sdlc as it ships, whose review
 * reads each finding's `severity` and files the cards of `followUp`: where that output has neither, the upgrade is held, the tree left as
 * it was, and the lines name the step and the field to declare; the same factory with both fields declared is upgraded. So a factory is
 * told as it upgrades, never when a run reaches its review. How an upgrade is held is the orchestrator's (`mergeBreaks`); this holds that
 * sdlc's own review steps name the two fields where a load reads them. sdlc 22.1 is read from git's history (`history.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FACTORY_UPGRADE } from 'agent-orchestrator';
import { readStatus, reconciledOnceAt } from 'agent-orchestrator/testing';
import { shippedAt } from './history.ts';
import { copyOf, handled, planOf, rendered, SDLC, storeEnv } from './template.ts';

const OLD = shippedAt('sdlc', '22.1.');
const NEW = copyOf(SDLC);
const NOW = /^\s*version:\s*(\d+\.\d+\.\d+)\s*$/m.exec(fs.readFileSync(path.join(NEW, 'nemia.yaml'), 'utf8'))?.[1] ?? '';
const TREES = await rendered(['without', 'graded', 'declared'].map((name) => ({ name, template: copyOf(OLD) })));

/** The reviewer's schema as the template `from` ships it. */
const schemaOf = (from: string) => fs.readFileSync(path.join(from, 'agents', 'agora', 'output.schema.json'), 'utf8');

/**
 * The factory `name` with its reviewer on an output of the factory's own, upgraded onto this sdlc, one pass of the controller run: its
 * conditions, and whether its tree took the upgrade.
 * @param name The factory.
 * @param schema The output its reviewer declares, as a schema's text.
 */
async function upgradedWith(name: string, schema: string) {
  const { store, tree } = TREES[name] ?? assert.fail(name);
  assert.ok(tree, `${name} was rendered`);
  const agents = path.join(tree, 'workflows', 'agents');
  const agora = fs.readFileSync(path.join(agents, 'agora.md'), 'utf8');
  const own = agora.replace('output: agora.schema.json\n', 'output: own.schema.json\n');
  assert.notEqual(own, agora, "the reviewer takes an output of the factory's own");
  fs.writeFileSync(path.join(agents, 'agora.md'), own);
  fs.writeFileSync(path.join(agents, 'own.schema.json'), schema);
  const [env, words] = [storeEnv(path.dirname(store)), ['--to', NOW, '--template', NEW]];
  await handled(env, FACTORY_UPGRADE, [name, ...words, '--plan', await planOf(env, name, words)]);
  await reconciledOnceAt(store);
  return {
    status: readStatus(store, name),
    took: fs.existsSync(path.join(tree, 'workflows', 'carried', 'review-round.ts')),
  };
}

/** The reviewer's schema at 22.1 with a severity on each finding, and still no follow-up. */
const graded = () => {
  const schema = JSON.parse(schemaOf(OLD)) as {
    properties: { findings: { items: { properties: Record<string, object>; required: string[] } } };
  };
  schema.properties.findings.items.properties.severity = { type: 'string' };
  schema.properties.findings.items.required.push('severity');
  return JSON.stringify(schema);
};

test.each([
  ['without', 'has no severity', schemaOf(OLD), 'severity'],
  ['graded', 'has a severity and no followUp', graded(), 'followUp'],
])('REFUSED: the factory %s, whose own reviewer output %s, is held at the upgrade, told the field', async (name, _, schema, field) => {
  const { status, took } = await upgradedWith(name, schema);
  const applied = status?.conditions.find((one) => one.type === 'Applied');
  assert.deepEqual([applied?.status, applied?.reason, took], ['False', 'MergeBreaks', false], 'the tree is left as it was');
  assert.ok(applied?.message?.includes(`\`${field}\``), applied?.message);
});

test('the same factory with both fields declared in its output is upgraded', async () => {
  const { status, took } = await upgradedWith('declared', schemaOf(NEW));
  assert.equal(took, true, JSON.stringify(status));
});
