/**
 * What the Give sheet reads of the proposals still to come (`skillsAskedOf`, `proposalFor`), and how a factory's skill is spelled on a
 * `skills:` line where two volumes hold its name (`factorySkillRowOf`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Proposal, SkillList, SkillUseList } from 'objects';
import { factorySkillRowOf } from '../src/lib/api/skills.ts';
import { proposalFor, skillsAskedOf, type SkillHolderRow } from '../src/lib/skillGives.ts';

type Asked = Pick<Proposal, 'metadata' | 'spec'>;

/** A proposal that updates one object to `spec`. */
const proposal = (name: string, kind: 'Agent' | 'Workflow', of: string, spec: Record<string, unknown>) =>
  ({ metadata: { name }, spec: { objects: [{ kind, verb: 'update', metadata: { name: of }, spec }] } }) as unknown as Asked;

/** A step's file with `line` in its frontmatter. */
const file = (line: string) => `---\nkind: step\n${line}---\nBuild.\n`;

/** The proposal that asks `look` of the agent or step `key`, whose file names `skills` now. */
const askedOf = (asks: readonly Asked[], key: string, skills: readonly string[]) => {
  const [workflow, name] = key.includes('/') ? key.split('/') : [null, key];
  const holder = {
    kind: 'step',
    name: name ?? '',
    workflow: workflow ?? null,
    origin: 'factory',
    skills,
    asked: skillsAskedOf(asks).get(key) ?? [],
  };
  return proposalFor(holder as SkillHolderRow, 'look');
};

test("a proposal is a row's where it changes whether that agent or step names the skill, and no other row's", () => {
  const agent = proposal('p1', 'Agent', 'builder', { skills: 'effect, look', body: 'Build.' });
  assert.equal(askedOf([agent], 'builder', ['effect']), 'p1', 'given');
  assert.equal(askedOf([agent], 'builder', ['effect', 'look']), null, 'it names it already');
  assert.equal(askedOf([agent], 'reviewer', []), null, 'another agent');
  const flow = proposal('p2', 'Workflow', 'release', {
    nodes: [
      { name: 'draft', file: file('skills: look\n') },
      { name: 'check', file: file('') },
      { name: 'listed', file: file('skills:\n  - look\n') },
      { name: 'keyed', keys: { skills: ['look'] } },
    ],
  });
  assert.equal(askedOf([agent, flow], 'release/draft', []), 'p2', "a step's file");
  assert.equal(askedOf([flow], 'release/check', []), null, 'a step the proposal sends as it was');
  assert.equal(askedOf([flow], 'release/check', ['look']), 'p2', 'taken back');
  assert.equal(askedOf([flow], 'release/listed', ['look']), null, 'a line the board cannot read says nothing');
  assert.equal(askedOf([flow], 'release/keyed', []), 'p2', "a step's keys");
});

test('a skill two volumes hold is written with its volume, and any other bare', () => {
  const use = { metadata: { name: 'look' }, spec: {}, status: { volume: 'web', storedIn: 'repository', namedBy: [] } };
  const written = (...served: string[]) =>
    factorySkillRowOf(
      use as unknown as SkillUseList['items'][number],
      new Map(served.map((name) => [name, { spec: {}, status: { entry: null } } as unknown as SkillList['items'][number]])),
    ).written;
  assert.equal(written('look@api', 'look@web'), 'look@web');
  assert.equal(written('look'), 'look');
  assert.equal(written(), 'look', 'found nowhere');
});
