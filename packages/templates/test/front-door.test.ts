/**
 * sdlc's front door as a factory gets it: applied with no setting set, its tree's wiring holds the `front-door` trigger selecting the
 * cards in the sprint and ready to work by sdlc's own labels (`sdlc/stage=sprint,sdlc/state=ready-to-work`), whatever else a card
 * carries — what that selector selects is `src/watch/selector.test.ts`'s, in the orchestrator; `front-door` loads with Iris hired into
 * its door and its answer — the door a judge whose fence writes nothing, since a judge that writes is refused at load — routing to
 * intake, build, quick and research by card nodes that start a run briefed by the card, to an answer, and to a card node that
 * sends it back to the backlog by `sdlc/stage=backlog`; every hire of the template names an agent of the team.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseAgent, parseFolder } from 'agent-orchestrator/workflow';
import { copyOf, rendered, SDLC } from './template.ts';

const COPY = copyOf(SDLC);
const TREES = await rendered([{ name: 'door', template: COPY }]);

/** The tree of the factory `name`, which the controller seeded. */
const treeOf = (name: string) => {
  const tree = TREES[name]?.tree;
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  return tree;
};

type Wiring = { hires: Record<string, string>; triggers?: Record<string, { selector: string; target: { kind: string; name: string } }> };

/** The wiring the render wrote into the tree of the factory `name`. */
const wiringOf = (name: string) => JSON.parse(fs.readFileSync(path.join(treeOf(name), 'factory.json'), 'utf8')) as Wiring;

/** The front door of the factory `name`, parsed with Iris hired into its door and its answer, as a run reads it. */
const frontDoorOf = (name: string) => {
  const folder = path.join(treeOf(name), 'workflows', 'front-door');
  const files = fs
    .readdirSync(folder)
    .filter((leaf) => leaf.endsWith('.md') && leaf !== 'README.md' && leaf !== 'WORKFLOW.md')
    .map((leaf) => [leaf.slice(0, -'.md'.length), fs.readFileSync(path.join(folder, leaf), 'utf8')] as const);
  const readIn = (dir: string) => (file: string) => {
    const at = path.join(dir, file);
    return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
  };
  const agents = path.join(treeOf(name), 'workflows', 'agents');
  const parsed = (agent: string) => parseAgent(agent, fs.readFileSync(path.join(agents, `${agent}.md`), 'utf8'), readIn(agents));
  return parseFolder(files, readIn(folder), new Map(['iris', 'usher'].map((agent) => [agent, parsed(agent)])), undefined, {
    factory: name,
    workflow: 'front-door',
    agents: { door: 'usher', answer: 'iris' },
  });
};

test('with no setting set, the factory has the front-door trigger, selecting the cards in the sprint and ready to work, to front-door', () => {
  assert.deepEqual(wiringOf('door').triggers, {
    'front-door': {
      selector: 'sdlc/stage=sprint,sdlc/state=ready-to-work',
      target: { kind: 'Workflow', name: 'front-door' },
      since: '',
    },
  });
});

test("every hire of sdlc names an agent of the team, the front door's among them", () => {
  const agents = fs.readdirSync(path.join(treeOf('door'), 'workflows', 'agents')).map((leaf) => leaf.replace(/\.md$/, ''));
  const hires = wiringOf('door').hires;
  assert.deepEqual([hires['front-door/door'], hires['front-door/answer']], ['usher', 'iris']);
  assert.deepEqual(
    Object.values(hires).filter((agent) => !agents.includes(agent)),
    [],
  );
});

test("the door's Routing names each of its routes, and the factory's rules route nothing, since only the door routes", () => {
  const door = fs.readFileSync(path.join(COPY, 'workflows', 'front-door', 'door.md'), 'utf8');
  const [from, to] = [door.indexOf('## Routing'), door.indexOf('Change nothing')];
  assert.ok(from >= 0 && to > from, 'door.md has its Routing, then what it changes');
  const routing = door.slice(from, to);
  assert.deepEqual(
    ['intake', 'build', 'quick', 'research', 'answer', 'backlog'].filter((route) => !routing.includes(`- \`${route}\`: `)),
    [],
  );
  assert.doesNotMatch(fs.readFileSync(path.join(COPY, 'RULES.md'), 'utf8'), /Routing/);
});

test('front-door loads with Iris as its judge, routing by card nodes, an answer, and a card node that sends the card back to the backlog', () => {
  const steps = frontDoorOf('door');
  const of = (step: string) => steps.find((s) => s.name === step);
  assert.deepEqual(steps.map((s) => s.name).sort(), ['answer', 'backlog', 'door', 'to-build', 'to-intake', 'to-quick', 'to-research']);
  assert.deepEqual([of('door')?.route, of('door')?.gate ?? false], [{ kind: 'judge' }, false]);
  assert.deepEqual(of('door')?.routes, {
    intake: ['to-intake'],
    build: ['to-build'],
    quick: ['to-quick'],
    research: ['to-research'],
    answer: ['answer'],
    backlog: ['backlog'],
  });
  for (const workflow of ['intake', 'build', 'quick', 'research'])
    assert.deepEqual([of(`to-${workflow}`)?.workflow, of(`to-${workflow}`)?.brief], [workflow, 'card']);
  assert.deepEqual([of('backlog')?.kind, of('backlog')?.workflow, of('backlog')?.relabel], ['card', undefined, ['sdlc/stage=backlog']]);
});
