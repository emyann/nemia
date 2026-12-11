/**
 * What a step was told, by layer, as the run object's sub-resource answers it (`GET /api/runs/:id/steps/:step?include=told`, `layers`):
 * each
 * layer from what the run froze at `nemia start` — the agent's instructions and skills, the person's custom instructions, the factory's
 * rules, the step's note, the skill and the deny its line adds, and the task — never from the agent's, the custom instructions', the
 * rules' or the step's file as it is now; and none for a record that froze no workflow. On the stand-ins: the runtime's test engine and
 * the test place.
 */
import { root } from './harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { toldOf } from './run-reads.ts';
import { startRun } from 'agent-orchestrator';
import { PRECEDENCE } from 'agent-orchestrator/run';
import { scratch } from 'test-kit/scratch';
import { testEngine } from 'agent-runtime/testing';
import { addFactory, attachWorkflow, plantRun, testPlace } from 'agent-orchestrator/testing';
import { appOver, eachTest, engineFor, runOver } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const runWith = runOver(() => stand().layer);
const app = eachTest(() => appOver(standIn(), stand()));

const WORKFLOWS = path.join(root, 'workflows');
const AGENT = path.join(WORKFLOWS, 'agents', 'layered.md');
const CUSTOM = path.join(root, 'custom-instructions', 'layered.md');
const TEAM = path.join(WORKFLOWS, 'layers');
const STEP = path.join(TEAM, 'write.md');

for (const skill of ['alpha', 'gamma']) {
  fs.mkdirSync(path.join(WORKFLOWS, 'skills', skill), { recursive: true });
  fs.writeFileSync(
    path.join(WORKFLOWS, 'skills', skill, 'SKILL.md'),
    `---\nname: ${skill}\ndescription: Use this to ${skill}.\n---\n${skill}.\n`,
  );
}
fs.mkdirSync(path.dirname(AGENT), { recursive: true });
fs.writeFileSync(AGENT, '---\ndescription: Use this to write.\nskills: alpha\n---\nYou are the writer.\n');
fs.mkdirSync(path.dirname(CUSTOM), { recursive: true });
fs.writeFileSync(CUSTOM, 'Be terse.\n');
fs.mkdirSync(TEAM, { recursive: true });
fs.writeFileSync(path.join(TEAM, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(
  STEP,
  '---\nkind: step\nworkspace: folder\nagent: layered\nskills: alpha, gamma\ndisallowedTools: WebFetch\n---\nWrite the note.\n',
);

/** What the step `write` of the run `id` was told (`…/steps/write?include=told`): `toldOf` throws unless it answers 200. */
const toldWrite = (id: string) => toldOf(app(), id, 'write');

describe('what a step was told reads, layer by layer, as the run froze it: no later edit of the agent, custom instructions, step or rules reaches it, and a record that froze none answers none', () => {
  const s = story(test);
  s.test(
    'each layer is answered as the run froze it: an edit of the agent, its custom instructions or the step since reaches none',
    async () => {
      const run = await runWith(engine(), startRun({ brief: 'Write a note.', repo: '', workflowDir: TEAM }));
      fs.writeFileSync(AGENT, '---\ndescription: Use this to write.\n---\nYou are someone else now.\n');
      fs.writeFileSync(CUSTOM, 'Be verbose.\n');
      fs.writeFileSync(STEP, '---\nkind: step\nworkspace: folder\nagent: layered\n---\nWrite an essay.\n');
      const write = await toldWrite(run.id);
      assert.deepEqual(write.layers && { ...write.layers, task: undefined }, {
        agent: 'layered',
        instructions: 'You are the writer.',
        custom: 'Be terse.',
        factory: null,
        agentSkills: ['alpha'],
        policy: 'Write the note.',
        addedSkills: ['gamma'],
        fence: [{ key: 'disallowedTools', value: 'WebFetch' }],
        task: undefined,
        via: 'prompt',
      });
      assert.ok(write.told?.startsWith(`${PRECEDENCE}\n\nWrite the note.\n\n## What was asked for`), write.told ?? 'null');
      assert.equal(
        write.layers?.task,
        write.told?.slice(`${PRECEDENCE}\n\nWrite the note.\n\n`.length),
        "a step not filed: the task is its preview's, after the note",
      );
    },
  );
  s.test(
    'a run started in a factory with rules answers them as a layer of their own, as it froze them: an edit or a removal since reaches none',
    async () => {
      fs.writeFileSync(STEP, '---\nkind: step\nworkspace: folder\nagent: layered\n---\nWrite the note.\n');
      addFactory({ name: 'ruled', volumes: [scratch('nemia-api-layers-ruled-')].map((r) => `${r}:rw`) });
      attachWorkflow({ factory: 'ruled', workflow: 'layers' });
      const rules = (words: string | null) =>
        app().request('/api/factories/ruled/words', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ rules: words }),
        });
      assert.equal((await rules('Never push on a Friday.')).status, 200);
      const start = () => runWith(engine(), startRun({ brief: 'Write a note.', repo: '', workflowDir: TEAM, factory: 'ruled' }));
      const run = await start();
      for (const edit of [() => rules('Push whenever.'), () => rules(null)]) {
        assert.equal((await edit()).status, 200);
        const write = await toldWrite(run.id);
        assert.equal(write.layers?.factory, 'Never push on a Friday.');
        assert.equal(write.layers?.custom, 'Be verbose.');
        assert.equal(write.layers?.policy, 'Write the note.');
        assert.equal(write.layers?.task?.includes('Never push'), false, 'the rules are not said again in the task');
      }
      const after = await toldWrite((await start()).id);
      assert.equal(after.layers?.factory, null, 'a run started once they are removed is told none');
    },
  );
  s.test('a record that froze no workflow answers no layers, and still what it was told', async () => {
    const id = 'layers-unfrozen';
    fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
    plantRun(
      root,
      id,
      JSON.stringify({
        id,
        place: { kind: 'folder' },
        workspace: path.join(root, 'runs', id, 'work'),
        brief: 'Write a note.',
        createdAt: '2026-10-03T00:00:00.000Z',
        workflowDir: TEAM,
        steps: { write: { taskId: null } },
      }),
    );
    const write = await toldWrite(id);
    assert.equal(write.layers, null);
    assert.ok(write.told?.includes('## What was asked for'), write.told ?? 'null');
  });
});
