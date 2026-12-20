/**
 * The instructions review's script (`workflows/instructions-review/told.ts`) driven as the review's step drives it: a process in a real
 * git repository, with a `nemia` first on the PATH that serves one factory.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';

const SCRIPT = path.join(BUILTIN_WORKFLOWS, 'instructions-review', 'told.ts');

/** A `nemia` that answers `get` of each object of `served` by its name, and refuses any other, first on a PATH. */
function nemiaServing(served: Readonly<Record<string, object>>) {
  const bin = scratch('instructions-review-bin-');
  fs.writeFileSync(path.join(bin, 'served.json'), JSON.stringify(served));
  fs.writeFileSync(
    path.join(bin, 'nemia'),
    `#!${process.execPath}\nconst o = require('./served.json')[process.argv[3]];\nif (!o) { console.error('not there'); process.exit(1); }\nconsole.log(JSON.stringify(o));\n`,
    { mode: 0o755 },
  );
  return `${bin}${path.delimiter}${process.env.PATH ?? ''}`;
}

describe('the script, as the step runs it', () => {
  const layers = {
    agent: 'implementer',
    instructions: 'Run `npm run check`.',
    custom: null,
    factory: 'Never `git push`.',
    policy: 'Build it.',
    task: null,
    agentSkills: ['look'],
    addedSkills: [],
  };
  const served = {
    'factories/acme': { spec: { workflows: ['dev', 'stats-review'] }, status: {} },
    'workflows/dev': {
      spec: {},
      status: {
        origin: 'factory',
        steps: [
          {
            name: 'build',
            spec: {
              disallowedTools: ['Bash(git push:*)'],
              checks: '[{"name":"c","run":"npm run gone"},{"name":"ci","condition":"ci","after":["c"]}]',
            },
            layers,
          },
          { name: 'land', spec: {}, layers: null },
          { name: 'approve', spec: { kind: 'command' }, layers },
        ],
      },
    },
    'workflows/stats-review': { spec: {}, status: { origin: 'builtin', steps: [{ name: 'argus', spec: {}, layers }] } },
    skills: {
      items: [
        { metadata: { name: 'house-style' }, status: { heldIn: 'home' } },
        { metadata: { name: 'spare' }, status: { heldIn: 'library' } },
      ],
    },
    'skills/house-style': { spec: { body: 'Write plainly.' }, status: {} },
    'skills/look': { spec: { body: 'Look at it.' }, status: {} },
  };
  const ran = (objects: Readonly<Record<string, object>>, out: string) => {
    const cwd = scratch('instructions-review-repo-');
    execFileSync('git', ['init', '-q'], { cwd });
    fs.writeFileSync(path.join(cwd, 'package.json'), '{"scripts":{"check":"true"}}');
    execFileSync('git', ['add', '.'], { cwd });
    return spawnSync(process.execPath, [SCRIPT, '--factory', 'acme', '--out', out], {
      cwd,
      env: { ...process.env, PATH: nemiaServing(objects) },
      encoding: 'utf8',
      timeout: 60_000,
    });
  };

  test("writes each text once, the skills of the factory's home among them, Nemia's own workflow and a step no agent is told left out, and prints the leads", () => {
    const out = scratch('instructions-review-out-');
    const { status, stdout, stderr } = ran(served, out);
    assert.equal(status, 0, stderr);
    assert.deepEqual(
      fs
        .readdirSync(out, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.md'))
        .sort(),
      ['agents/implementer.md', 'rules.md', 'skills/house-style.md', 'skills/look.md', 'steps/dev.build.md'],
    );
    assert.match(
      fs.readFileSync(path.join(out, 'steps/dev.build.md'), 'utf8'),
      /Build it\.[\s\S]*Bash\(git push:\*\)[\s\S]*- ci, after c: waits on the condition ci/,
    );
    assert.deepEqual(
      [...stdout.matchAll(/^- \[(\S+)\]/gm)].map((m) => m[1]),
      ['refused', 'missing'],
    );
  });

  test('REFUSED: a workflow the factory lists that does not read', () => {
    const { 'workflows/dev': _, ...without } = served;
    assert.equal(ran(without, scratch('instructions-review-out-')).status, 1);
  });
});
