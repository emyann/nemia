/**
 * The search of a factory's own definitions (`definitionsSearched`), on a scratch store over a templated factory whose tree is written by
 * hand: each match by its object, its step or file, its line and the version an edit carries, and never by a path of the tree; the page
 * after a page; and each refusal by its reason, a pattern that backtracks without end among them.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import type { StatusDetails } from 'objects';
import { scratch } from 'test-kit/scratch';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { plantFactory } from '../../testing.ts';
import type { Env } from '../config/config.store.ts';
import { runWith as runEngine } from '../runner.ts';
import { engineOf } from '../runtime-client.ts';
import { currentOf } from './current.verb.ts';
import { definitionsSearched, type DefinitionsAsked } from './search.verb.ts';

const ROOT = scratch('wf-searched-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const PLACE = { home: ROOT, repo: ROOT };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const run = <A, E>(program: Effect.Effect<A, E, any>) => runWith(engineOf(engine().layer), program) satisfies Promise<A>;

const TREE: Readonly<Record<string, string>> = {
  'factory.json': JSON.stringify({ workflows: ['dev'], hires: {} }),
  'workflows/dev/WORKFLOW.md': '---\ndescription: Press a draft.\n---\n# dev\n',
  'workflows/dev/plan.md': '---\nkind: step\nplace: folder\n---\nPlan.\r\nThen press (once).\r\n',
  'workflows/dev/judge.sh': 'echo press\n',
  'workflows/dev/README.md': 'press, for a person\n',
  'workflows/agents/drafter.md': '---\nharness: claude\n---\nYou PRESS.\n',
  'workflows/skills/outline/SKILL.md': '---\nname: outline\ndescription: Outline.\n---\nThe tree: press.\n',
  'home/.claude/skills/outline/SKILL.md': '---\nname: outline\ndescription: Outline.\n---\nThe home: press.\n',
  'home/.claude/skills/slow/SKILL.md': `---\nname: slow\ndescription: Slow.\n---\n${'a'.repeat(40)}b\n`,
};

beforeAll(() => {
  const repo = scratch('wf-searched-repo-');
  const volumes = [{ path: repo, readOnly: false }];
  plantFactory(ROOT, 'mill', JSON.stringify({ volumes, template: { source: '/t/team', version: '0.1.0', params: {} } }));
  plantFactory(ROOT, 'plain', JSON.stringify({ volumes }));
  for (const [file, text] of Object.entries(TREE)) {
    const to = path.join(ROOT, 'factories', 'mill', 'tree', file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
  }
});

/** The page of `mill`'s definitions `asked` answers. */
const searched = (asked: DefinitionsAsked) => run(definitionsSearched(PLACE, 'mill', asked));

/** Each line of the page `asked` answers, as its object, its step or file, its number and its text. */
const linesOf = async (asked: DefinitionsAsked) =>
  (await searched(asked)).items.map(({ kind, name, step, file, line, text }) => [kind, name, step ?? file ?? null, line, text]);

describe('ANSWERED: each line by the object that holds it', () => {
  test('a workflow by its page, its steps and its files, an agent and a skill where a proposal changes it; a README is none of them', async () => {
    assert.deepEqual(await linesOf({ pattern: '[Pp]ress' }), [
      ['Skill', 'outline', null, 5, 'The home: press.'],
      ['Workflow', 'dev', null, 2, 'description: Press a draft.'],
      ['Workflow', 'dev', 'plan', 6, 'Then press (once).'],
      ['Workflow', 'dev', 'judge.sh', 1, 'echo press'],
    ]);
  });

  test('each carries the version its definition is served at, which an edit of it names, and no path of the tree', async () => {
    const found = await searched({ pattern: 'press', ignoreCase: 'true' });
    assert.equal(found.total, 5);
    for (const { kind, name, resourceVersion } of found.items)
      assert.equal(resourceVersion, (await run(currentOf(PLACE, 'mill', kind, name))).version, `${kind} ${name}`);
    assert.equal(/SKILL\.md|WORKFLOW\.md|plan\.md|workflows\/|tree/.test(JSON.stringify(found.items).replace('The tree', '')), false);
  });

  test('fixed reads the pattern as the text itself, and kind searches that kind alone', async () => {
    assert.deepEqual(await linesOf({ pattern: 'press (once).', fixed: 'true' }), [['Workflow', 'dev', 'plan', 6, 'Then press (once).']]);
    assert.deepEqual(await linesOf({ pattern: 'press', ignoreCase: 'true', kind: 'Agent' }), [['Agent', 'drafter', null, 4, 'You PRESS.']]);
  });

  test('a page at a time: the token of a page reads the lines after it, and the last has none', async () => {
    const all = await linesOf({ pattern: 'press' });
    const first = await searched({ pattern: 'press', limit: '2' });
    const token = first.metadata.continue;
    assert.ok(token !== undefined);
    const second = await searched({ pattern: 'press', limit: '2', continue: token });
    assert.deepEqual([first.total, first.metadata.remainingItemCount, second.metadata.continue], [all.length, 1, undefined]);
    assert.deepEqual([...first.items, ...second.items], (await searched({ pattern: 'press' })).items);
  });
});

describe('REFUSED: Invalid, by its reason', () => {
  test.for([
    ['an empty pattern', 'mill', { pattern: '' }, 'FieldValueRequired', 'query.pattern'],
    ['a pattern that does not compile', 'mill', { pattern: '(' }, 'FieldValueInvalid', 'query.pattern'],
    ['a pattern that backtracks without end', 'mill', { pattern: '^(a+)+$' }, 'FieldValueInvalid', 'query.pattern'],
    ['a factory with no definitions of its own', 'plain', { pattern: 'press' }, 'FieldValueNotSupported', 'params.name'],
  ] as const)('%s', async ([, factory, asked, reason, field]) => {
    const refusal = (await run(Effect.flip(definitionsSearched(PLACE, factory, asked)))) as { _tag: string; details?: StatusDetails };
    assert.deepEqual([refusal._tag, refusal.details?.causes], ['Invalid', [{ reason, field }]]);
  });
});
